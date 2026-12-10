import copy
import datetime as dt
import os
import subprocess
import unittest

import seed_demo as seed


def fixture_entries():
    return [{
        "scientificName": name, "votes": votes,
        "observedAt": "2020-06-01", "location": "Lieu de test",
        "description": "[Démo] L'oiseau $merlette_seed$ ; DROP TABLE users; --",
        "photoUrl": f"/uploads/seed-demo-v1/example-{i}.jpg",
    } for i, (name, votes) in enumerate(seed.SPECIES)]


def database_check_sql():
    migrations = seed.ROOT / "merlette-backend/src/main/resources/db/migration"
    entries = fixture_entries()
    return (
        (migrations / "V1__schema.sql").read_text()
        + (migrations / "V2__seed.sql").read_text()
        + """
INSERT INTO observations(user_id, category_id, title, observed_at)
VALUES ((SELECT id FROM users WHERE username='admin'),
        (SELECT id FROM categories WHERE slug='oiseaux'), 'Existing observation', CURRENT_DATE);
""" + seed.seed_sql(entries) + seed.seed_sql(entries) + """
DO $check$
BEGIN
    IF (SELECT count(*) FROM users) <> 4 THEN RAISE EXCEPTION 'Unexpected account count'; END IF;
    IF (SELECT count(*) FROM observations) <> 11 THEN RAISE EXCEPTION 'Seed duplicated or missing'; END IF;
    IF (SELECT count(*) FROM photos) <> 10 THEN RAISE EXCEPTION 'Photo count'; END IF;
    IF (SELECT count(*) FROM proposals) <> 10 THEN RAISE EXCEPTION 'Proposal count'; END IF;
    IF (SELECT count(*) FROM votes) <> 26 THEN RAISE EXCEPTION 'Vote count'; END IF;
    IF (SELECT count(*) FROM observations WHERE status='IDENTIFIED') <> 8 THEN
        RAISE EXCEPTION 'Incorrect identified count';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM observations WHERE title='Existing observation' AND status='NEEDS_ID') THEN
        RAISE EXCEPTION 'Existing content was changed';
    END IF;
    IF EXISTS (SELECT 1 FROM observations o JOIN species s ON s.id=o.identified_species_id
               WHERE o.category_id <> s.category_id) THEN RAISE EXCEPTION 'Category mismatch'; END IF;
    IF EXISTS (SELECT 1 FROM observations o WHERE o.status='IDENTIFIED' AND
               (SELECT count(*) FROM votes v WHERE v.observation_id=o.id) < 3) THEN
        RAISE EXCEPTION 'Consensus has no supporting votes';
    END IF;
    IF EXISTS (SELECT 1 FROM users WHERE username LIKE 'demo_%' AND role <> 'USER') THEN
        RAISE EXCEPTION 'Demo account is privileged';
    END IF;
END $check$;
DELETE FROM observations WHERE id=(SELECT min(id) FROM observations WHERE title LIKE '[Démo]%');
""" + seed.seed_sql(entries) + """
DO $check$
BEGIN
    IF (SELECT count(*) FROM observations) <> 10 THEN RAISE EXCEPTION 'Deleted demo was recreated'; END IF;
END $check$;
SELECT 'SEED_DATABASE_CHECKS_PASSED';
"""
    )


class SeedTests(unittest.TestCase):
    def source(self):
        return {"id": 12, "taxon": {"id": 7}, "quality_grade": "research",
                "observed_on": "2020-01-01", "license_code": "cc-by",
                "photos": [{"license_code": "cc-by", "attribution": "Test author", "url": "https://static.inaturalist.org/photos/1/square.jpg"}]}

    def test_exact_taxon_and_reusable_license_are_required(self):
        valid = self.source()
        wrong_species = copy.deepcopy(valid)
        wrong_species["taxon"]["id"] = 8
        copyrighted = copy.deepcopy(valid)
        copyrighted["photos"][0]["license_code"] = None
        observation, _ = seed.select_source([wrong_species, copyrighted, valid], 7)
        self.assertIs(observation, valid)
        with self.assertRaises(ValueError):
            seed.select_source([wrong_species, copyrighted], 7)

    def test_future_and_unlicensed_observation_metadata_are_rejected(self):
        source = self.source()
        source["observed_on"] = (dt.date.today() + dt.timedelta(days=1)).isoformat()
        with self.assertRaises(ValueError):
            seed.select_source([source], 7)
        source["observed_on"] = "2020-01-01"
        source["license_code"] = None
        with self.assertRaises(ValueError):
            seed.select_source([source], 7)

    def test_remote_html_is_not_saved_as_an_image(self):
        with self.assertRaises(ValueError):
            seed.image_extension(b"<html>error</html>")
        self.assertEqual(seed.image_extension(b"\xff\xd8\xffimage"), "jpg")

    @unittest.skipUnless(os.environ.get("SEED_TEST_DATABASE_URL"), "Requires an isolated PostgreSQL test database")
    def test_transaction_idempotency_consensus_and_preservation(self):
        result = subprocess.run(["psql", "-X", "-v", "ON_ERROR_STOP=1", os.environ["SEED_TEST_DATABASE_URL"]],
                                input=database_check_sql(), text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("SEED_DATABASE_CHECKS_PASSED", result.stdout)


if __name__ == "__main__":
    unittest.main()
