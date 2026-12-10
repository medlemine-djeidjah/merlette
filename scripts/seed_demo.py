#!/usr/bin/env python3
"""Seed ten labelled demo observations once, without changing existing community data.

Run on the VPS after deployment. Uses only Python's standard library and Docker Compose.
Images and source metadata are fetched before the database transaction; failure inserts nothing.
"""
import datetime as dt
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
COMPOSE = ["docker", "compose", "-f", "docker-compose.yml", "-f", "docker-compose.https.yml"]
MARKER_EMAIL = "catalog-v1@demo.merlette.invalid"
DISABLED_PASSWORD = "!merlette-demo-v1-disabled"
LICENSES = {"cc0", "cc-by", "cc-by-sa"}
# One identified example per category, plus two observations awaiting votes.
SPECIES = [
    ("Cyanistes caeruleus", 3), ("Bellis perennis", 3),
    ("Coccinella septempunctata", 3), ("Sciurus vulgaris", 3),
    ("Podarcis muralis", 3), ("Amanita muscaria", 3),
    ("Cyprinus carpio", 3), ("Helix pomatia", 3),
    ("Erithacus rubecula", 1), ("Apis mellifera", 1),
]


def db_command(program, *args):
    # Credentials stay inside the container; never interpolate or print the .env file.
    return COMPOSE + ["exec", "-T", "db", "sh", "-c",
                      'exec "$@" -U "$POSTGRES_USER" -d "$POSTGRES_DB"', "sh", program, *args]


def sql(query):
    result = subprocess.run(db_command("psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1"),
                            input=query, text=True, capture_output=True, check=True, cwd=ROOT)
    return result.stdout.strip()


def quote(value):
    return "'" + str(value).replace("'", "''") + "'"


def fetch(url, max_bytes=5 * 1024 * 1024):
    for attempt in range(3):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "MerletteDemoSeed/1.0"})
            with urllib.request.urlopen(request, timeout=25) as response:
                data = response.read(max_bytes + 1)
                if len(data) > max_bytes:
                    raise ValueError("Remote file exceeds the size limit")
                return data
        except (OSError, ValueError):
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))


def api(resource, **params):
    # Below iNaturalist's rate limit; requests are intentionally sequential.
    time.sleep(1)
    url = "https://api.inaturalist.org/v1/" + resource + "?" + urllib.parse.urlencode(params)
    return json.loads(fetch(url))["results"]


def image_extension(data):
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "webp"
    raise ValueError("Source did not return a JPEG, PNG or WebP image")


def select_source(observations, taxon_id):
    for observation in observations:
        if observation.get("license_code") not in LICENSES:
            continue
        if observation.get("quality_grade") != "research" or observation.get("taxon", {}).get("id") != taxon_id:
            continue
        try:
            observed = dt.date.fromisoformat(observation.get("observed_on") or "")
        except ValueError:
            continue
        if observed > dt.date.today():
            continue
        for photo in observation.get("photos", []):
            if photo.get("license_code") in LICENSES and photo.get("attribution"):
                return observation, photo
    raise ValueError("No exact-species observation with a reusable photo was found")


def prepare(scientific_name, votes, index):
    taxa = api("taxa", q=scientific_name, is_active="true", per_page=10)
    taxon = next((t for t in taxa if t["name"].casefold() == scientific_name.casefold()), None)
    if not taxon:
        raise ValueError(f"Exact taxon missing: {scientific_name}")
    observations = api("observations", taxon_id=taxon["id"], quality_grade="research",
                       photos="true", license="cc0,cc-by,cc-by-sa", photo_license="cc0,cc-by,cc-by-sa",
                       per_page=30, order_by="votes", order="desc")
    source, photo = select_source(observations, taxon["id"])
    photo_url = photo["url"].replace("/square.", "/medium.")
    parsed = urllib.parse.urlsplit(photo_url)
    if parsed.scheme != "https" or parsed.hostname not in {
        "static.inaturalist.org", "inaturalist-open-data.s3.amazonaws.com",
    }:
        raise ValueError("Unexpected photo host")
    data = fetch(photo_url)
    filename = f"example-{index}.{image_extension(data)}"
    license_code = photo["license_code"]
    license_url = ("https://creativecommons.org/publicdomain/zero/1.0/" if license_code == "cc0"
                   else f"https://creativecommons.org/licenses/{license_code.removeprefix('cc-')}/4.0/")
    source_url = f"https://www.inaturalist.org/observations/{int(source['id'])}"
    description = (
        "Exemple de démonstration Merlette, issu d’une observation iNaturalist. "
        "Les comptes et votes Merlette de cet exemple sont des données de démonstration.\n"
        f"Source : {source_url}\nPhoto : {photo['attribution']}\nLicence : {license_url}\n"
        f"Métadonnées de la source : {source['license_code'].upper()}. "
        "Photo redimensionnée par iNaturalist, sans autre modification."
    )
    return {
        "scientificName": scientific_name, "votes": votes,
        "observedAt": source["observed_on"],
        "location": (source.get("place_guess") or "Lieu non précisé par la source")[:200],
        "description": description, "photoUrl": f"/uploads/seed-demo-v1/{filename}",
    }, filename, data


def seed_sql(entries):
    payload = quote(json.dumps(entries, ensure_ascii=False))
    tag = "$merlette_seed$"
    while tag in payload:
        tag = tag[:-1] + "x$"
    return f"""
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL standard_conforming_strings = on;
SELECT pg_advisory_xact_lock(641759302);
DO {tag}
DECLARE
    item jsonb;
    author_id integer;
    voter_ids integer[];
    voter_id integer;
    observation_id integer;
    proposal_id integer;
    species_row species%ROWTYPE;
    i integer := 0;
BEGIN
    IF EXISTS (SELECT 1 FROM users WHERE email = {quote(MARKER_EMAIL)}
               AND password_hash = {quote(DISABLED_PASSWORD)}) THEN
        RETURN;
    END IF;
    -- Unique constraints abort on account collisions instead of adopting an existing account.
    INSERT INTO users (username, email, password_hash, bio)
    VALUES ('demo_merlette', {quote(MARKER_EMAIL)}, {quote(DISABLED_PASSWORD)},
            'Compte de démonstration. Photos sourcées et créditées dans chaque observation. Connexion désactivée.')
    RETURNING id INTO author_id;
    voter_ids := ARRAY[author_id];
    FOR i IN 1..2 LOOP
        INSERT INTO users (username, email, password_hash, bio)
        VALUES ('demo_identifieur_' || i, 'voter-' || i || '-v1@demo.merlette.invalid',
                {quote(DISABLED_PASSWORD)}, 'Compte de démonstration pour illustrer le consensus. Connexion désactivée.')
        RETURNING id INTO voter_id;
        voter_ids := array_append(voter_ids, voter_id);
    END LOOP;
    i := 0;
    FOR item IN SELECT value FROM jsonb_array_elements({payload}::jsonb) LOOP
        i := i + 1;
        SELECT * INTO STRICT species_row FROM species WHERE scientific_name = item->>'scientificName';
        INSERT INTO observations (user_id, category_id, title, description, observed_at, location_name, created_at)
        VALUES (author_id, species_row.category_id, '[Démo] ' || left(species_row.common_name, 110),
                item->>'description', (item->>'observedAt')::date, item->>'location',
                now() - i * interval '1 hour')
        RETURNING id INTO observation_id;
        INSERT INTO photos (observation_id, url, position) VALUES (observation_id, item->>'photoUrl', 0);
        INSERT INTO proposals (observation_id, species_id, user_id)
        VALUES (observation_id, species_row.id, author_id) RETURNING id INTO proposal_id;
        FOREACH voter_id IN ARRAY voter_ids[1:(item->>'votes')::int] LOOP
            INSERT INTO votes (observation_id, proposal_id, user_id) VALUES (observation_id, proposal_id, voter_id);
        END LOOP;
        -- Every vote supports the single proposal: three votes meet both PRD thresholds.
        IF (item->>'votes')::int >= 3 THEN
            UPDATE observations SET status = 'IDENTIFIED', identified_species_id = species_row.id
            WHERE id = observation_id;
        END IF;
    END LOOP;
END {tag};
COMMIT;
"""


def backup():
    directory = ROOT / "backups"
    directory.mkdir(mode=0o700, exist_ok=True)
    path = directory / ("before-demo-seed-" + dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%S%fZ") + ".dump")
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "wb") as stream:
        subprocess.run(db_command("pg_dump", "-Fc"), stdout=stream, check=True, cwd=ROOT)
    print(f"Private database backup: {path}", flush=True)


def main():
    if sql(f"SELECT EXISTS (SELECT 1 FROM users WHERE email={quote(MARKER_EMAIL)} AND password_hash={quote(DISABLED_PASSWORD)});") == "t":
        print("Demo seed already applied; existing data left untouched.")
        return
    available = set(sql("SELECT scientific_name FROM species;").splitlines())
    missing = [name for name, _ in SPECIES if name not in available]
    if missing:
        raise ValueError("Missing reference species: " + ", ".join(missing))
    prepared = []
    for i, (name, votes) in enumerate(SPECIES):
        print(f"Preparing licensed demo photo: {name}", flush=True)
        prepared.append(prepare(name, votes, i))
    backup()
    for _, filename, data in prepared:
        subprocess.run(COMPOSE + ["exec", "-T", "backend", "sh", "-c",
                       'mkdir -p /app/uploads/seed-demo-v1 && cat > "$1"', "sh",
                       f"/app/uploads/seed-demo-v1/{filename}"], input=data, check=True, cwd=ROOT)
    sql(seed_sql([entry for entry, _, _ in prepared]))
    print("Demo seed applied: 10 observations, 8 identified, 2 awaiting votes; 3 demo accounts with login disabled.")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"Demo seed failed: {error}", file=sys.stderr)
        sys.exit(1)
