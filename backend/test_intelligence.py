import unittest
from unittest.mock import patch

import backend.main as main
from fastapi.testclient import TestClient


class IntelligenceTests(unittest.TestCase):
    def test_hashtags_deduplicate_case_insensitively_and_keep_original(self):
        tags = main._extract_hashtags(
            "Try this #Fitness plan with #fitness and #NYC",
            ["Fitness", "nyc"]
        )
        self.assertEqual([tag["hashtag"] for tag in tags], ["#Fitness", "#NYC"])
        self.assertEqual([tag["normalized"] for tag in tags], ["fitness", "nyc"])

    def test_hashtag_suggestions_are_separate_and_topic_based(self):
        result = main.build_hashtag_intelligence(
            "A quick workout for busy mornings #fitness",
            ["fitness"],
            {"category": "Fitness", "summary": "A short workout routine."}
        )
        self.assertEqual(result["main_content_niche"], "Fitness")
        self.assertIn("#fitness", result["categories"]["content_niche"])
        self.assertNotIn("#fitness", result["suggested_hashtags"])
        self.assertTrue(result["suggested_hashtags"])
        self.assertIsNone(result["historical_frequency"])

    def test_demographics_unavailable_and_comment_language_sample_labelled(self):
        result = main.build_audience_demographics([
            {"text": "This is a useful video"},
            {"text": "مرحبا"},
            {"text": ""}
        ])
        self.assertEqual(result["age_distribution"]["status"], "unavailable")
        self.assertEqual(result["gender_distribution"]["status"], "unavailable")
        self.assertEqual(result["geographic_distribution"]["status"], "unavailable")
        self.assertEqual(result["comment_language_distribution"]["sample_size"], 3)
        self.assertIn("sampled comments", result["comment_language_distribution"]["label"])
        self.assertEqual(result["comment_language_distribution"]["data"][0]["language_or_script"], "Arabic-script (language uncertain)")

    def test_creator_profile_without_username_is_gracefully_unavailable(self):
        result = main.extract_creator_profile({"ownerFullName": "Creator"})
        self.assertEqual(result["display_name"], "Creator")
        self.assertIsNone(result["username"])
        self.assertEqual(result["availability"], "unavailable")

    def test_creator_profile_fields_map_from_profile_actor(self):
        class FakeDataset:
            def iterate_items(self):
                return iter([{
                    "username": "sample_creator",
                    "fullName": "Sample Creator",
                    "biography": "Public bio",
                    "profilePicUrl": "https://example.test/pic.jpg",
                    "followersCount": 120,
                    "followsCount": 50,
                    "postsCount": 20,
                    "externalUrl": "https://example.test",
                    "externalUrls": [{"url": "https://example.test"}, {"url": "https://shop.test"}],
                    "verified": True,
                    "private": False
                }])

        class FakeActor:
            def call(self, run_input):
                self.run_input = run_input
                return {"id": "run-1", "defaultDatasetId": "dataset-1"}

        class FakeClient:
            actor_client = FakeActor()

            def __init__(self, token):
                self.token = token

            def actor(self, actor_id):
                self.asserted_actor_id = actor_id
                return self.actor_client

            def dataset(self, dataset_id):
                return FakeDataset()

        with patch.dict("os.environ", {"APIFY_API_TOKEN": "test-token"}), patch.object(main, "ApifyClient", FakeClient):
            result = main.extract_creator_profile({"ownerUsername": "sample_creator"})

        self.assertEqual(result["display_name"], "Sample Creator")
        self.assertEqual(result["followers_count"], 120)
        self.assertEqual(result["following_count"], 50)
        self.assertEqual(result["posts_count"], 20)
        self.assertEqual(result["external_links"], ["https://example.test", "https://shop.test"])
        self.assertIs(result["is_verified"], True)
        self.assertIs(result["is_private"], False)

    def test_missing_profile_fields_do_not_crash(self):
        class FakeDataset:
            def iterate_items(self):
                return iter([{"username": "sparse_creator"}])

        class FakeActor:
            def call(self, run_input):
                return {"defaultDatasetId": "dataset-1"}

        class FakeClient:
            def __init__(self, token):
                pass

            def actor(self, actor_id):
                return FakeActor()

            def dataset(self, dataset_id):
                return FakeDataset()

        with patch.dict("os.environ", {"APIFY_API_TOKEN": "test-token"}), patch.object(main, "ApifyClient", FakeClient):
            result = main.extract_creator_profile({"ownerUsername": "sparse_creator"})

        self.assertEqual(result["availability"], "partial")
        self.assertIsNone(result["biography"])
        self.assertIn("followers_count", result["missing_fields"])

    def test_endpoint_keeps_existing_response_fields(self):
        fake_comments = {"comments": [{"text": "hello", "id": "1"}], "diagnostics": {}}
        with patch.object(main, "extract_reel", return_value=({
            "url": "https://www.instagram.com/p/test/",
            "ownerUsername": "sample_creator",
            "caption": "A workout #fitness",
            "hashtags": ["fitness"],
            "transcript": "spoken words"
        }, "https://example.test/video.mp4")), \
             patch.object(main, "extract_comments", return_value=fake_comments), \
             patch.object(main, "extract_creator_profile", return_value={"username": "sample_creator"}), \
             patch.object(main, "analyze_video", return_value={
                 "analysis": {"category": "Fitness", "summary": "Workout"},
                 "finish_reason": "completed"
             }):
            response = main.analyze_reel(main.ReelRequest(instagram_url="https://www.instagram.com/p/test/"))

        for field in ("success", "instagram", "model", "analysis", "finish_reason", "transcript_available", "comments_data"):
            self.assertIn(field, response)
        self.assertIn("creator_profile", response)
        self.assertIn("hashtag_intelligence", response)
        self.assertIn("audience_demographics", response)

    def test_development_frontend_origin_passes_cors_preflight(self):
        response = TestClient(main.app).options(
            "/api/analyze-reel",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type"
            }
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers.get("access-control-allow-origin"), "http://localhost:5173")


if __name__ == "__main__":
    unittest.main()
