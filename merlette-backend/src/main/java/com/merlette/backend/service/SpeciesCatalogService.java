package com.merlette.backend.service;

import com.merlette.backend.dto.SpeciesDto;
import com.merlette.backend.entity.Category;
import com.merlette.backend.entity.Species;
import com.merlette.backend.repository.CategoryRepository;
import com.merlette.backend.repository.SpeciesRepository;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Enrichit le référentiel d'espèces via les API publiques gratuites iNaturalist v1 et Wikipédia FR
 * (aucune clé API requise), avec mise en cache mémoire.
 */
@Service
@RequiredArgsConstructor
public class SpeciesCatalogService {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final HttpClient CLIENT = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NORMAL)
            .connectTimeout(Duration.ofSeconds(4))
            .build();
    private static final String USER_AGENT = "Merlette/1.0 (https://github.com/medlemine-djeidjah/merlette)";

    private static final Map<String, String> CATEGORY_TO_ICONIC = Map.of(
            "oiseaux", "Aves",
            "plantes", "Plantae",
            "insectes", "Insecta",
            "mammiferes", "Mammalia",
            "reptiles-amphibiens", "Reptilia,Amphibia",
            "champignons", "Fungi",
            "poissons", "Actinopterygii");

    private static final ExecutorService POOL = Executors.newFixedThreadPool(6, r -> {
        Thread t = new Thread(r, "species-enrich");
        t.setDaemon(true);
        return t;
    });

    private final SpeciesRepository speciesRepository;
    private final CategoryRepository categoryRepository;

    private final Map<String, ExternalTaxon> taxonCache = new ConcurrentHashMap<>();
    private final Map<String, List<ExternalTaxon>> searchCache = new ConcurrentHashMap<>();
    private final Map<String, SpeciesDetailDto> detailCache = new ConcurrentHashMap<>();

    public record SpeciesCardDto(
            Integer localId,
            Long externalId,
            String commonName,
            String scientificName,
            String categorySlug,
            String categoryName,
            String photoUrl,
            String photoAttribution,
            String wikipediaUrl,
            Integer observationsCount,
            String conservationStatus) {}

    public record SpeciesDetailDto(
            Integer localId,
            Long externalId,
            String commonName,
            String scientificName,
            String categorySlug,
            String categoryName,
            String photoUrl,
            String photoAttribution,
            String wikipediaUrl,
            String summary,
            Integer observationsCount,
            String conservationStatus,
            String rank,
            List<String> taxonomy) {}

    public record EnsureSpeciesRequest(String commonName, String scientificName, String categorySlug) {}

    private record ExternalTaxon(
            Long id,
            String commonName,
            String scientificName,
            String iconicTaxon,
            String photoUrl,
            String photoAttribution,
            String wikipediaUrl,
            Integer observationsCount,
            String conservationStatus,
            String rank) {}

    /**
     * Explore le référentiel : résultats locaux enrichis + résultats iNaturalist (1M+ espèces).
     */
    @Transactional(readOnly = true)
    public List<SpeciesCardDto> explore(String q, String categorySlug, int limit) {
        int max = Math.clamp(limit, 1, 30);
        String query = (q == null || q.isBlank()) ? null : q.trim();
        String slug = (categorySlug == null || categorySlug.isBlank()) ? null : categorySlug.trim();

        Map<String, Category> categoriesBySlug = new LinkedHashMap<>();
        categoryRepository.findAll().forEach(c -> categoriesBySlug.put(c.getSlug(), c));

        // 1. Local Merlette species (enrich photos/stats in parallel, cached)
        String pattern = query == null ? null : query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        List<Species> localMatches = speciesRepository.search(pattern, slug, max);

        List<CompletableFuture<ExternalTaxon>> lookups = localMatches.stream()
                .map(s -> CompletableFuture.supplyAsync(() -> lookupByScientificName(s.getScientificName()), POOL))
                .toList();

        Map<String, SpeciesCardDto> merged = new LinkedHashMap<>();
        for (int i = 0; i < localMatches.size(); i++) {
            Species s = localMatches.get(i);
            ExternalTaxon ext = lookups.get(i).join();
            merged.put(s.getScientificName().toLowerCase(Locale.ROOT), new SpeciesCardDto(
                    s.getId(),
                    ext != null ? ext.id() : null,
                    s.getCommonName(),
                    s.getScientificName(),
                    s.getCategory().getSlug(),
                    s.getCategory().getName(),
                    ext != null ? ext.photoUrl() : null,
                    ext != null ? ext.photoAttribution() : null,
                    ext != null ? ext.wikipediaUrl() : null,
                    ext != null ? ext.observationsCount() : null,
                    ext != null ? ext.conservationStatus() : null));
        }

        // 2. When searching (q >= 2 chars), expand with iNaturalist's global biodiversity dataset
        if (query != null && query.length() >= 2 && merged.size() < max) {
            List<ExternalTaxon> external = searchINaturalist(query, slug, max);
            for (ExternalTaxon t : external) {
                if (merged.size() >= max) break;
                String key = t.scientificName().toLowerCase(Locale.ROOT);
                if (merged.containsKey(key)) continue;

                String mappedSlug = slug != null ? slug : mapIconicToSlug(t.iconicTaxon());
                Category cat = categoriesBySlug.getOrDefault(mappedSlug, categoriesBySlug.get("autres"));
                merged.put(key, new SpeciesCardDto(
                        null,
                        t.id(),
                        t.commonName(),
                        t.scientificName(),
                        cat != null ? cat.getSlug() : mappedSlug,
                        cat != null ? cat.getName() : "Autres",
                        t.photoUrl(),
                        t.photoAttribution(),
                        t.wikipediaUrl(),
                        t.observationsCount(),
                        t.conservationStatus()));
            }
        }

        return new ArrayList<>(merged.values());
    }

    /**
     * Fiche détaillée d'une espèce (iNaturalist + résumé Wikipédia FR).
     */
    @Transactional(readOnly = true)
    public SpeciesDetailDto details(String scientificName, String fallbackCommonName, String fallbackSlug) {
        String sci = scientificName == null ? "" : scientificName.trim();
        if (sci.isBlank()) {
            throw com.merlette.backend.exception.ApiException.badRequest("Nom scientifique requis.");
        }
        String cacheKey = sci.toLowerCase(Locale.ROOT);
        SpeciesDetailDto cached = detailCache.get(cacheKey);
        if (cached != null) {
            return cached;
        }

        Species local = speciesRepository.findAll().stream()
                .filter(s -> s.getScientificName().equalsIgnoreCase(sci))
                .findFirst().orElse(null);

        ExternalTaxon ext = lookupByScientificName(sci);
        String common = local != null ? local.getCommonName()
                : (ext != null && ext.commonName() != null && !ext.commonName().isBlank()) ? ext.commonName()
                : (fallbackCommonName != null && !fallbackCommonName.isBlank() ? fallbackCommonName : sci);

        String slug = local != null ? local.getCategory().getSlug()
                : (fallbackSlug != null && !fallbackSlug.isBlank() ? fallbackSlug
                : ext != null ? mapIconicToSlug(ext.iconicTaxon()) : "autres");
        Category cat = categoryRepository.findBySlug(slug).orElse(null);

        WikiSummary wiki = fetchWikipediaSummary(common, sci, ext != null ? ext.wikipediaUrl() : null);
        List<String> taxonomy = ext != null ? fetchTaxonomy(ext.id()) : List.of();

        String photo = ext != null && ext.photoUrl() != null ? ext.photoUrl() : (wiki != null ? wiki.thumbnail() : null);
        String wikiUrl = wiki != null && wiki.pageUrl() != null ? wiki.pageUrl() : (ext != null ? ext.wikipediaUrl() : null);

        SpeciesDetailDto detail = new SpeciesDetailDto(
                local != null ? local.getId() : null,
                ext != null ? ext.id() : null,
                common,
                sci,
                cat != null ? cat.getSlug() : slug,
                cat != null ? cat.getName() : "Autres",
                photo,
                ext != null ? ext.photoAttribution() : null,
                wikiUrl,
                wiki != null ? wiki.extract() : null,
                ext != null ? ext.observationsCount() : null,
                ext != null ? ext.conservationStatus() : null,
                ext != null ? ext.rank() : "species",
                taxonomy);

        detailCache.put(cacheKey, detail);
        return detail;
    }

    /**
     * Garanti qu'une espèce (ex. trouvée via iNaturalist) existe en base locale afin de pouvoir être proposée.
     */
    @Transactional
    public SpeciesDto ensureLocal(EnsureSpeciesRequest req) {
        if (req == null || req.scientificName() == null || req.scientificName().isBlank()) {
            throw com.merlette.backend.exception.ApiException.badRequest("Nom scientifique obligatoire.");
        }
        String sci = req.scientificName().trim();
        if (sci.length() > 150) sci = sci.substring(0, 150);
        final String finalSci = sci;

        Species existing = speciesRepository.findAll().stream()
                .filter(s -> s.getScientificName().equalsIgnoreCase(finalSci))
                .findFirst().orElse(null);
        if (existing != null) {
            return SpeciesDto.from(existing);
        }

        String common = (req.commonName() == null || req.commonName().isBlank()) ? finalSci : req.commonName().trim();
        if (common.length() > 150) common = common.substring(0, 150);

        String slug = (req.categorySlug() == null || req.categorySlug().isBlank()) ? "autres" : req.categorySlug().trim();
        Category category = categoryRepository.findBySlug(slug)
                .or(() -> categoryRepository.findBySlug("autres"))
                .orElseGet(() -> categoryRepository.findAll().getFirst());

        Species created = new Species();
        created.setCommonName(common);
        created.setScientificName(finalSci);
        created.setCategory(category);
        return SpeciesDto.from(speciesRepository.save(created));
    }

    // --- External API helpers (fail-safe, cached) ---------------------------

    private ExternalTaxon lookupByScientificName(String scientificName) {
        String key = scientificName.toLowerCase(Locale.ROOT);
        if (taxonCache.containsKey(key)) {
            return taxonCache.get(key);
        }
        List<ExternalTaxon> results = searchINaturalist(scientificName, null, 3);
        ExternalTaxon match = results.stream()
                .filter(t -> t.scientificName().equalsIgnoreCase(scientificName))
                .findFirst()
                .orElse(results.isEmpty() ? null : results.getFirst());
        if (match != null) {
            taxonCache.put(key, match);
        }
        return match;
    }

    private List<ExternalTaxon> searchINaturalist(String query, String categorySlug, int limit) {
        String key = (query.toLowerCase(Locale.ROOT) + "|" + (categorySlug == null ? "" : categorySlug) + "|" + limit);
        List<ExternalTaxon> cached = searchCache.get(key);
        if (cached != null) return cached;

        try {
            StringBuilder url = new StringBuilder("https://api.inaturalist.org/v1/taxa?locale=fr&is_active=true&rank=species,subspecies&per_page=")
                    .append(Math.min(limit, 20))
                    .append("&q=")
                    .append(URLEncoder.encode(query, StandardCharsets.UTF_8));
            if (categorySlug != null && CATEGORY_TO_ICONIC.containsKey(categorySlug)) {
                url.append("&iconic_taxa=").append(URLEncoder.encode(CATEGORY_TO_ICONIC.get(categorySlug), StandardCharsets.UTF_8));
            }
            HttpRequest req = HttpRequest.newBuilder(URI.create(url.toString()))
                    .timeout(Duration.ofSeconds(4))
                    .header("User-Agent", USER_AGENT)
                    .header("Accept", "application/json")
                    .GET().build();
            HttpResponse<String> res = CLIENT.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) return List.of();

            JsonNode results = JSON.readTree(res.body()).path("results");
            List<ExternalTaxon> list = new ArrayList<>();
            for (JsonNode n : results) {
                String sci = n.path("name").asString("").trim();
                if (sci.isBlank()) continue;
                String common = n.path("preferred_common_name").asString("").trim();
                if (common.isBlank()) common = sci;
                else common = capitalize(common);

                JsonNode photoNode = n.path("default_photo");
                String photo = photoNode.path("medium_url").asString("");
                if (photo.isBlank()) photo = photoNode.path("url").asString("");
                String attribution = photoNode.path("attribution").asString("");
                String wikiUrl = n.path("wikipedia_url").asString("");
                String status = n.path("conservation_status").path("status").asString("");
                Integer obsCount = n.path("observations_count").isNumber() ? n.path("observations_count").asInt() : null;

                ExternalTaxon taxon = new ExternalTaxon(
                        n.path("id").asLong(),
                        common,
                        sci,
                        n.path("iconic_taxon_name").asString(""),
                        photo.isBlank() ? null : photo,
                        attribution.isBlank() ? null : attribution,
                        wikiUrl.isBlank() ? null : wikiUrl,
                        obsCount,
                        status.isBlank() ? null : status.toUpperCase(Locale.ROOT),
                        n.path("rank").asString("species"));
                list.add(taxon);
                taxonCache.putIfAbsent(sci.toLowerCase(Locale.ROOT), taxon);
            }
            searchCache.put(key, list);
            return list;
        } catch (Exception ignored) {
            return List.of();
        }
    }

    private List<String> fetchTaxonomy(Long taxonId) {
        if (taxonId == null) return List.of();
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.inaturalist.org/v1/taxa/" + taxonId + "?locale=fr"))
                    .timeout(Duration.ofSeconds(4))
                    .header("User-Agent", USER_AGENT)
                    .GET().build();
            HttpResponse<String> res = CLIENT.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) return List.of();
            JsonNode results = JSON.readTree(res.body()).path("results");
            if (!results.isArray() || results.isEmpty()) return List.of();
            JsonNode ancestors = results.get(0).path("ancestors");
            List<String> chain = new ArrayList<>();
            for (JsonNode a : ancestors) {
                String rank = a.path("rank").asString("");
                if (List.of("kingdom", "class", "order", "family", "genus").contains(rank)) {
                    String label = a.path("preferred_common_name").asString("").trim();
                    String name = a.path("name").asString("").trim();
                    chain.add(!label.isBlank() ? capitalize(label) : name);
                }
            }
            return chain;
        } catch (Exception ignored) {
            return List.of();
        }
    }

    private record WikiSummary(String extract, String pageUrl, String thumbnail) {}

    private WikiSummary fetchWikipediaSummary(String commonName, String scientificName, String iNatWikiUrl) {
        // 1. Try French Wikipedia by common name, then scientific name
        for (String candidate : List.of(commonName, scientificName)) {
            WikiSummary s = fetchWikiEndpoint("fr", candidate);
            if (s != null) return s;
        }
        // 2. Fallback to English Wikipedia if iNaturalist links an EN article
        if (iNatWikiUrl != null && iNatWikiUrl.contains("en.wikipedia.org/wiki/")) {
            String title = iNatWikiUrl.substring(iNatWikiUrl.lastIndexOf("/wiki/") + 6);
            return fetchWikiEndpoint("en", title);
        }
        return null;
    }

    private WikiSummary fetchWikiEndpoint(String lang, String title) {
        if (title == null || title.isBlank()) return null;
        try {
            String encoded = URLEncoder.encode(title.replace(' ', '_'), StandardCharsets.UTF_8);
            HttpRequest req = HttpRequest.newBuilder(URI.create("https://" + lang + ".wikipedia.org/api/rest_v1/page/summary/" + encoded))
                    .timeout(Duration.ofSeconds(4))
                    .header("User-Agent", USER_AGENT)
                    .header("Accept", "application/json")
                    .GET().build();
            HttpResponse<String> res = CLIENT.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) return null;
            JsonNode node = JSON.readTree(res.body());
            if ("disambiguation".equals(node.path("type").asString(""))) return null;
            String extract = node.path("extract").asString("").trim();
            if (extract.isBlank()) return null;
            String pageUrl = node.path("content_urls").path("desktop").path("page").asString("");
            String thumb = node.path("thumbnail").path("source").asString("");
            return new WikiSummary(extract, pageUrl.isBlank() ? null : pageUrl, thumb.isBlank() ? null : thumb);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static String mapIconicToSlug(String iconic) {
        if (iconic == null) return "autres";
        return switch (iconic) {
            case "Aves" -> "oiseaux";
            case "Plantae" -> "plantes";
            case "Insecta", "Arachnida" -> "insectes";
            case "Mammalia" -> "mammiferes";
            case "Reptilia", "Amphibia" -> "reptiles-amphibiens";
            case "Fungi" -> "champignons";
            case "Actinopterygii" -> "poissons";
            default -> "autres";
        };
    }

    private static String capitalize(String s) {
        if (s.isEmpty()) return s;
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
