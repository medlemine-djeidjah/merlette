package com.merlette.backend.controller;

import com.merlette.backend.dto.CreateSpeciesRequest;
import com.merlette.backend.dto.SpeciesDto;
import com.merlette.backend.dto.SpeciesObservationsDto;
import com.merlette.backend.service.SpeciesCatalogService;
import com.merlette.backend.service.SpeciesService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@Tag(name = "Espèces", description = "Recherche et référentiel des espèces (local + iNaturalist/Wikipédia)")
@RequestMapping("/api/species")
@RequiredArgsConstructor
public class SpeciesController {

    private final SpeciesService speciesService;
    private final SpeciesCatalogService catalogService;

    @GetMapping
    public List<SpeciesDto> search(@RequestParam(required = false) String q,
                                   @RequestParam(required = false) String category,
                                   @RequestParam(required = false) Integer limit) {
        return speciesService.search(q, category, limit);
    }

    @GetMapping("/explore")
    public List<SpeciesCatalogService.SpeciesCardDto> explore(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(defaultValue = "24") int limit) {
        return catalogService.explore(q, category, limit);
    }

    @GetMapping("/info")
    public SpeciesCatalogService.SpeciesDetailDto info(
            @RequestParam String scientificName,
            @RequestParam(required = false) String commonName,
            @RequestParam(required = false) String category) {
        return catalogService.details(scientificName, commonName, category);
    }

    @PostMapping("/ensure")
    public SpeciesDto ensure(@RequestBody SpeciesCatalogService.EnsureSpeciesRequest request) {
        return catalogService.ensureLocal(request);
    }

    @GetMapping("/observations")
    public SpeciesObservationsDto observations(@RequestParam String scientificName) {
        return speciesService.observations(scientificName);
    }

    @GetMapping("/{id}")
    public SpeciesDto get(@PathVariable Integer id) {
        return speciesService.get(id);
    }

    /** Admin uniquement (voir SecurityConfig). */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SpeciesDto create(@Valid @RequestBody CreateSpeciesRequest request) {
        return speciesService.create(request);
    }
}
