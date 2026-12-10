package com.merlette.backend.dto;

/** Local observations identified by consensus, separate from iNaturalist statistics. */
public record SpeciesObservationsDto(long count, Integer latestObservationId) {}
