package com.merlette.backend.controller;

import com.merlette.backend.exception.ApiException;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Résout les liens raccourcis de cartes (ex. maps.app.goo.gl, goo.gl/maps) en suivant
 * les redirections HTTP de manière sécurisée (protection SSRF) afin d'en extraire les coordonnées GPS.
 */
@RestController
@Tag(name = "Localisation", description = "Résolution de liens de cartes (tous fournisseurs)")
@RequestMapping("/api/location")
public class LocationController {

    private static final int MAX_HOPS = 6;
    private static final HttpClient CLIENT = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    private static final Pattern GOOGLE_EXACT = Pattern.compile("!3d(-?\\d+\\.\\d+)!4d(-?\\d+\\.\\d+)");
    private static final Pattern AT_COORDS = Pattern.compile("@(-?\\d+\\.\\d+),(-?\\d+\\.\\d+)");
    private static final Pattern OSM_HASH = Pattern.compile("#map=\\d+/(-?\\d+\\.\\d+)/(-?\\d+\\.\\d+)");
    private static final Pattern OSM_PARAMS = Pattern.compile("[?&]mlat=(-?\\d+\\.\\d+).*?[&]mlon=(-?\\d+\\.\\d+)");
    private static final Pattern BING_CP = Pattern.compile("[?&]cp=(-?\\d+\\.\\d+)(?:~|%7E)(-?\\d+\\.\\d+)");
    private static final Pattern QUERY_PAIR = Pattern.compile("(?:[?&](?:q|query|ll|sll|center|destination|point)=|/search/)([-+]?\\d+\\.\\d+)(?:,|%2C|\\+)+([-+]?\\d+\\.\\d+)");

    public record ResolveRequest(String url) {}

    public record ResolveResponse(String resolvedUrl, Double latitude, Double longitude) {}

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
        if (coords != null) {
            return new ResolveResponse(uri.toString(), coords[0], coords[1]);
        }

        // Follow redirects manually so every hop is SSRF-checked
        for (int hop = 0; hop < MAX_HOPS; hop++) {
            try {
                HttpRequest req = HttpRequest.newBuilder(uri)
                        .timeout(Duration.ofSeconds(5))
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
                        return new ResolveResponse(uri.toString(), coords[0], coords[1]);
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

        return new ResolveResponse(uri.toString(), null, null);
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
