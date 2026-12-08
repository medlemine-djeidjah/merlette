package com.merlette.backend.controller;

import com.merlette.backend.exception.ApiException;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.net.InetAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Résolution de liens de cartes (tous fournisseurs) et géocodage inverse (coordonnées -> nom du lieu).
 */
@RestController
@Tag(name = "Localisation", description = "Résolution de liens de cartes et géocodage inverse")
@RequestMapping("/api/location")
public class LocationController {

    private static final int MAX_HOPS = 6;
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final HttpClient CLIENT = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(4))
            .build();

    private static final Pattern GOOGLE_EXACT = Pattern.compile("!3d(-?\\d+\\.\\d+)!4d(-?\\d+\\.\\d+)");
    private static final Pattern AT_COORDS = Pattern.compile("@(-?\\d+\\.\\d+),(-?\\d+\\.\\d+)");
    private static final Pattern OSM_HASH = Pattern.compile("#map=\\d+/(-?\\d+\\.\\d+)/(-?\\d+\\.\\d+)");
    private static final Pattern OSM_PARAMS = Pattern.compile("[?&]mlat=(-?\\d+\\.\\d+).*?[&]mlon=(-?\\d+\\.\\d+)");
    private static final Pattern BING_CP = Pattern.compile("[?&]cp=(-?\\d+\\.\\d+)(?:~|%7E)(-?\\d+\\.\\d+)");
    private static final Pattern QUERY_PAIR = Pattern.compile("(?:[?&](?:q|query|ll|sll|center|destination|point)=|/search/)([-+]?\\d+\\.\\d+)(?:,|%2C|\\+)+([-+]?\\d+\\.\\d+)");
    private static final Pattern GOOGLE_PLACE_NAME = Pattern.compile("/maps/place/([^/@?]+)");

    public record ResolveRequest(String url) {}

    public record ResolveResponse(String resolvedUrl, Double latitude, Double longitude, String placeName) {}

    public record ReverseResponse(String placeName) {}

    @GetMapping("/reverse")
    public ReverseResponse reverse(@RequestParam double lat, @RequestParam double lng) {
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
            throw ApiException.badRequest("Coordonnées GPS invalides.");
        }
        return new ReverseResponse(reverseGeocode(lat, lng));
    }

    @PostMapping("/resolve")
    public ResolveResponse resolve(@RequestBody ResolveRequest request) {
        if (request == null || request.url() == null || request.url().isBlank()) {
            throw ApiException.badRequest("URL de carte obligatoire.");
        }
        String current = request.url().trim();
        if (current.length() > 1000) {
            throw ApiException.badRequest("URL trop longue.");
        }

        URI uri = parseAndValidatePublicUri(current);
        double[] coords = extractCoords(uri.toString());

        if (coords == null) {
            for (int hop = 0; hop < MAX_HOPS; hop++) {
                try {
                    HttpRequest req = HttpRequest.newBuilder(uri)
                            .timeout(Duration.ofSeconds(4))
                            .header("User-Agent", "Merlette/1.0")
                            .GET()
                            .build();
                    HttpResponse<Void> res = CLIENT.send(req, HttpResponse.BodyHandlers.discarding());
                    int status = res.statusCode();
                    if (status >= 300 && status < 400) {
                        String location = res.headers().firstValue("location").orElse(null);
                        if (location == null || location.isBlank()) {
                            break;
                        }
                        uri = parseAndValidatePublicUri(uri.resolve(location).toString());
                        coords = extractCoords(uri.toString());
                        if (coords != null) {
                            break;
                        }
                    } else {
                        break;
                    }
                } catch (ApiException e) {
                    throw e;
                } catch (Exception ignored) {
                    break;
                }
            }
        }

        String resolved = uri.toString();
        String placeName = extractPlaceNameFromUrl(resolved);
        if (coords != null && (placeName == null || placeName.isBlank())) {
            placeName = reverseGeocode(coords[0], coords[1]);
        }

        return new ResolveResponse(
                resolved,
                coords != null ? coords[0] : null,
                coords != null ? coords[1] : null,
                placeName);
    }

    private static String reverseGeocode(double lat, double lng) {
        try {
            String url = String.format(
                    Locale.ROOT,
                    "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=%.6f&lon=%.6f&zoom=14&accept-language=fr",
                    lat, lng);
            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(4))
                    .header("User-Agent", "Merlette/1.0 (https://github.com/medlemine-djeidjah/merlette)")
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> res = CLIENT.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() != 200) {
                return null;
            }
            JsonNode root = JSON.readTree(res.body());
            JsonNode address = root.path("address");
            Set<String> parts = new LinkedHashSet<>();

            String spot = firstText(address, "park", "leisure", "nature_reserve", "forest", "natural", "tourism", "suburb", "neighbourhood");
            String city = firstText(address, "city", "town", "village", "municipality", "county");
            String country = firstText(address, "country");

            if (spot != null) parts.add(spot);
            if (city != null) parts.add(city);
            if (parts.isEmpty() && country != null) parts.add(country);
            else if (parts.size() == 1 && country != null) parts.add(country);

            if (!parts.isEmpty()) {
                String label = String.join(", ", parts);
                return label.length() > 180 ? label.substring(0, 180) : label;
            }

            String display = root.path("display_name").asString("");
            if (!display.isBlank()) {
                String[] chunks = display.split(",");
                String shortLabel = chunks.length >= 2
                        ? (chunks[0].trim() + ", " + chunks[1].trim())
                        : chunks[0].trim();
                return shortLabel.length() > 180 ? shortLabel.substring(0, 180) : shortLabel;
            }
        } catch (Exception ignored) {
            // Geocoding is best-effort; user can still edit manually
        }
        return null;
    }

    private static String firstText(JsonNode node, String... keys) {
        if (node == null || node.isMissingNode()) return null;
        for (String key : keys) {
            JsonNode child = node.path(key);
            if (!child.isMissingNode() && !child.isNull()) {
                String v = child.asString("").trim();
                if (!v.isBlank()) return v;
            }
        }
        return null;
    }

    private static String extractPlaceNameFromUrl(String url) {
        Matcher m = GOOGLE_PLACE_NAME.matcher(url);
        if (!m.find()) return null;
        try {
            String decoded = URLDecoder.decode(m.group(1).replace('+', ' '), StandardCharsets.UTF_8).trim();
            if (decoded.isBlank() || decoded.matches("[-+]?\\d+\\.\\d+.*")) return null;
            return decoded.length() > 180 ? decoded.substring(0, 180) : decoded;
        } catch (Exception ignored) {
            return null;
        }
    }

    private static URI parseAndValidatePublicUri(String raw) {
        URI uri;
        try {
            uri = URI.create(raw);
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("URL de carte invalide.");
        }
        String scheme = uri.getScheme();
        if (scheme == null || (!scheme.equalsIgnoreCase("http") && !scheme.equalsIgnoreCase("https"))) {
            throw ApiException.badRequest("L'URL doit commencer par http:// ou https://.");
        }
        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw ApiException.badRequest("Nom d'hôte invalide dans l'URL.");
        }
        try {
            for (InetAddress addr : InetAddress.getAllByName(host)) {
                if (addr.isAnyLocalAddress()
                        || addr.isLoopbackAddress()
                        || addr.isLinkLocalAddress()
                        || addr.isSiteLocalAddress()
                        || addr.isMulticastAddress()) {
                    throw ApiException.badRequest("Cette adresse n'est pas autorisée.");
                }
            }
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw ApiException.badRequest("Impossible de joindre ce fournisseur de carte.");
        }
        return uri;
    }

    static double[] extractCoords(String url) {
        for (Pattern p : new Pattern[]{GOOGLE_EXACT, AT_COORDS, OSM_HASH, OSM_PARAMS, BING_CP, QUERY_PAIR}) {
            Matcher m = p.matcher(url);
            if (m.find()) {
                try {
                    double lat = Double.parseDouble(m.group(1));
                    double lng = Double.parseDouble(m.group(2));
                    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
                        return new double[]{lat, lng};
                    }
                } catch (NumberFormatException ignored) {
                    // try next pattern
                }
            }
        }
        return null;
    }
}
