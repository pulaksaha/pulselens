import json
import asyncio
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from pydantic import ValidationError

import backend.main as main
from backend.models.prediction import CreatorContext, PredictionRequest, ReelScript
from backend.services import prediction_engine


class PredictionTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)
        self.context = {
            "niche": "independent fitness coaching",
            "target_audience": "busy beginners who want short home workouts",
            "primary_goal": "Increase engagement",
            "content_language": "English",
            "preferred_content_format": "voiceover tutorial",
            "available_resources": "phone camera, resistance band",
            "preferred_video_duration": 30,
            "audience_timezone": "Asia/Kolkata"
        }
        self.analysis = {
            "success": True,
            "instagram": {"views": 1200, "likes": 70, "comments": 8, "caption": "A short home workout #fitness", "hashtags": ["fitness"]},
            "analysis": {"summary": "A short resistance band workout", "category": "Fitness", "scenes": [], "audio": {"transcript": "Start here"}},
            "comments_data": {"comments": [{"text": "Helpful routine", "likes": 2}], "extracted": 1},
            "creator_profile": {"followers_count": 850}
        }
        self.request_json = {"analysis": self.analysis, "creator_context": self.context}
        self.response = valid_prediction()

    def test_openapi_definition_loads_with_prediction_schemas(self):
        response = self.client.get("/openapi.json")
        self.assertEqual(response.status_code, 200)
        schema = response.json()
        self.assertIn("/api/predictions/generate", schema["paths"])
        self.assertIn("PredictionRequest", schema["components"]["schemas"])
        self.assertIn("PredictionResponse", schema["components"]["schemas"])

    def _mock_completion(self, content=None):
        return {
            "choices": [{"message": {"content": json.dumps(content or self.response)}}],
            "usage": {"prompt_tokens": 100, "completion_tokens": 200, "total_tokens": 300}
        }

    def test_valid_creator_questionnaire(self):
        parsed = CreatorContext.model_validate(self.context)
        self.assertEqual(parsed.niche, "independent fitness coaching")
        self.assertEqual(parsed.preferred_video_duration, 30)

    def test_missing_required_questionnaire_fields_returns_422(self):
        response = self.client.post("/api/predictions/generate", json={
            "analysis": self.analysis,
            "creator_context": {"niche": "Fitness"}
        })
        self.assertEqual(response.status_code, 422)

    def test_successful_ai_prediction_is_typed_structured_json(self):
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion", return_value=self._mock_completion()
        ) as provider:
            response = self.client.post("/api/predictions/generate", json=self.request_json)
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertTrue(body["success"])
        self.assertTrue(body["prediction_id"])
        self.assertEqual(body["creator_context"]["niche"], self.context["niche"])
        self.assertEqual(body["script"]["scenes"][0]["start_seconds"], 0)
        self.assertIsNone(body["performance_forecast"]["estimated_views"])
        self.assertEqual(body["performance_forecast"]["status"], "insufficient_historical_data")
        sent_payload = provider.call_args.args[0]
        self.assertFalse(sent_payload["stream"])
        self.assertNotIn("response_format", sent_payload)
        self.assertLess(len(sent_payload["messages"][0]["content"]), 12000)
        self.assertEqual(sent_payload["max_tokens"], 8192)
        self.assertEqual(sent_payload["reasoning_effort"], "none")
        self.assertIn('"recommended_topic"', sent_payload["messages"][0]["content"])

    def test_from_reel_endpoint_analyzes_once_then_generates_prediction(self):
        analysis_result = self.analysis
        prediction = prediction_engine.PredictionResponse.model_validate(self.response)
        with patch.object(main, "analyze_reel_data", return_value=analysis_result) as analyze_once, \
             patch.object(main, "generate_prediction", return_value=prediction) as generate_once:
            response = self.client.post("/api/predictions/from-reel", json={
                "instagram_url": "https://www.instagram.com/reel/example/",
                "creator_context": self.context
            })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(analyze_once.call_count, 1)
        self.assertEqual(generate_once.call_count, 1)
        self.assertEqual(generate_once.call_args.args[0].analysis, analysis_result)
        self.assertIn("reel_analysis", response.json())
        self.assertIn("prediction", response.json())

    def test_from_reel_provider_timeout_preserves_analysis_for_prediction_retry(self):
        with patch.object(main, "analyze_reel_data", return_value=self.analysis) as analyze_once, \
             patch.object(main, "generate_prediction", side_effect=prediction_engine.PredictionProviderTimeout(120)):
            response = self.client.post("/api/predictions/from-reel", json={
                "instagram_url": "https://www.instagram.com/reel/example/",
                "creator_context": self.context
            })
        self.assertEqual(response.status_code, 504)
        detail = response.json()["detail"]
        self.assertEqual(detail["reel_analysis"], self.analysis)
        self.assertEqual(detail["prediction_retry_endpoint"], "/api/predictions/generate")
        self.assertEqual(analyze_once.call_count, 1)

    def test_invalid_ai_json_is_retried_once_then_returns_502(self):
        bad = {"choices": [{"message": {"content": "not json"}}], "usage": {}}
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion", side_effect=[bad, bad]
        ) as provider:
            response = self.client.post("/api/predictions/generate", json=self.request_json)
        self.assertEqual(response.status_code, 502)
        self.assertEqual(provider.call_count, 2)

    def test_schema_invalid_prediction_gets_one_schema_guided_repair_retry(self):
        invalid = valid_prediction()
        del invalid["script"]["scenes"][0]["visual_instructions"]
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion",
            side_effect=[self._mock_completion(invalid), self._mock_completion()]
        ) as provider:
            response = self.client.post("/api/predictions/generate", json=self.request_json)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(provider.call_count, 2)
        repair = provider.call_args.args[0]["messages"][-1]["content"]
        self.assertIn("script.scenes.0.visual_instructions", repair)

    def test_provider_timeout_retries_once_then_returns_504(self):
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion", side_effect=prediction_engine.PredictionProviderTimeout(8)
        ) as provider, patch.object(prediction_engine.time, "sleep"):
            response = self.client.post("/api/predictions/generate", json=self.request_json)
        self.assertEqual(response.status_code, 504)
        self.assertIn("8 seconds", response.json()["detail"])
        self.assertEqual(provider.call_count, 2)

    def test_http_client_enforces_total_request_deadline(self):
        async def delayed_provider(*args, **kwargs):
            await asyncio.sleep(0.1)
            return self._mock_completion()

        with patch.object(prediction_engine, "_async_request_completion", new=delayed_provider):
            with self.assertRaises(prediction_engine.PredictionProviderTimeout):
                prediction_engine._request_completion({}, "test-key", "https://provider.example/v1", 0.01)

    def test_transient_timeout_retries_once_and_can_succeed(self):
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion",
            side_effect=[prediction_engine.PredictionProviderTimeout(8), self._mock_completion()]
        ) as provider, patch.object(prediction_engine.time, "sleep"):
            response = self.client.post("/api/predictions/generate", json=self.request_json)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(provider.call_count, 2)

    def test_rate_limit_retries_once(self):
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion",
            side_effect=[prediction_engine.PredictionProviderError("AI provider returned HTTP status 429.", retryable=True), self._mock_completion()]
        ) as provider, patch.object(prediction_engine.time, "sleep"):
            response = self.client.post("/api/predictions/generate", json=self.request_json)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(provider.call_count, 2)

    def test_permanent_provider_failure_is_not_retried(self):
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion",
            side_effect=prediction_engine.PredictionProviderError("AI provider returned HTTP status 400.")
        ) as provider:
            response = self.client.post("/api/predictions/generate", json=self.request_json)
        self.assertEqual(response.status_code, 502)
        self.assertEqual(provider.call_count, 1)

    def test_insufficient_history_forces_null_numerical_forecast(self):
        output = valid_prediction()
        output["performance_forecast"].update({
            "status": "available",
            "estimated_views": {"minimum": 10, "maximum": 20},
            "estimated_engagement_rate": {"minimum": 1.0, "maximum": 2.0},
            "confidence": "high"
        })
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion", return_value=self._mock_completion(output)
        ):
            response = self.client.post("/api/predictions/generate", json=self.request_json)
        self.assertEqual(response.status_code, 200, response.text)
        forecast = response.json()["performance_forecast"]
        self.assertEqual(forecast["status"], "insufficient_historical_data")
        self.assertIsNone(forecast["estimated_views"])
        self.assertIsNone(forecast["estimated_engagement_rate"])

    def test_five_performance_samples_allow_model_forecast(self):
        output = valid_prediction()
        output["performance_forecast"].update({
            "status": "available",
            "estimated_views": {"minimum": 800, "maximum": 1400},
            "estimated_engagement_rate": {"minimum": 4.0, "maximum": 6.0},
            "confidence": "low"
        })
        request_json = dict(self.request_json)
        request_json["historical_analyses"] = [
            {"instagram": {"views": 900 + index, "likes": 50, "comments": 5, "hashtags": ["fitness"]}}
            for index in range(4)
        ]
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion", return_value=self._mock_completion(output)
        ):
            response = self.client.post("/api/predictions/generate", json=request_json)
        self.assertEqual(response.status_code, 200, response.text)
        forecast = response.json()["performance_forecast"]
        self.assertEqual(forecast["status"], "available")
        self.assertEqual(forecast["estimated_views"]["minimum"], 800)

    def test_general_upload_timing_is_forced_low_confidence(self):
        output = valid_prediction()
        output["upload_schedule"]["confidence"] = "high"
        output["upload_schedule"]["recommended_time_windows"][0]["confidence"] = "high"
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion", return_value=self._mock_completion(output)
        ):
            response = self.client.post("/api/predictions/generate", json=self.request_json)
        self.assertEqual(response.status_code, 200, response.text)
        schedule = response.json()["upload_schedule"]
        self.assertEqual(schedule["confidence"], "low")
        self.assertEqual(schedule["evidence_source"], "general_estimate")
        self.assertEqual(schedule["recommended_time_windows"][0]["confidence"], "low")
        self.assertEqual(schedule["timezone"], "Asia/Kolkata")

    def test_account_posting_history_is_marked_as_timing_evidence(self):
        request_json = dict(self.request_json)
        request_json["posting_history"] = [{
            "posted_at": "2026-10-12T18:30:00+05:30", "timezone": "Asia/Kolkata",
            "views": 1800, "likes": 110, "comments": 12
        }]
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion", return_value=self._mock_completion()
        ):
            response = self.client.post("/api/predictions/generate", json=request_json)
        self.assertEqual(response.status_code, 200, response.text)
        schedule = response.json()["upload_schedule"]
        self.assertEqual(schedule["evidence_source"], "account_historical_performance")
        self.assertEqual(schedule["recommended_time_windows"][0]["evidence_source"], "account_historical_performance")

    def test_missing_comment_analysis_and_profile_fields_are_supported(self):
        request_json = {
            "analysis": {"instagram": {"views": 100}, "analysis": {"summary": "Short clip"}},
            "creator_context": self.context
        }
        with patch.dict("os.environ", prediction_env()), patch.object(
            prediction_engine, "_request_completion", return_value=self._mock_completion()
        ):
            response = self.client.post("/api/predictions/generate", json=request_json)
        self.assertEqual(response.status_code, 200, response.text)

    def test_script_scene_timestamps_and_duration_are_validated(self):
        with self.assertRaises(ValidationError):
            ReelScript.model_validate({
                "title": "Broken timeline", "duration_seconds": 10, "hook": "Start",
                "scenes": [{
                    "scene_number": 1, "start_seconds": 0, "end_seconds": 12,
                    "visual_instructions": "Show the movement", "spoken_dialogue_or_voiceover": "Go",
                    "on_screen_text": "Start", "editing_and_transition_instructions": "Cut"
                }],
                "background_music_direction": "Light", "caption": "Caption", "call_to_action": "Save"
            })
        good = ReelScript.model_validate(self.response["script"])
        self.assertEqual(good.scenes[0].start_seconds, 0)
        self.assertLessEqual(good.scenes[-1].end_seconds, good.duration_seconds)

    def test_prediction_response_is_valid_json_model(self):
        parsed = prediction_engine.PredictionResponse.model_validate(self.response)
        serialized = json.loads(parsed.model_dump_json())
        self.assertIn("content_strategy", serialized)
        self.assertIn("upload_schedule", serialized)
        self.assertIn("hashtag_strategy", serialized)
        self.assertIn("improvements", serialized)
        self.assertIn("performance_forecast", serialized)


def prediction_env():
    return {
        "PREDICTION_AI_API_KEY": "test-key",
        "PREDICTION_AI_BASE_URL": "https://provider.example/v1",
        "PREDICTION_AI_MODEL": "test-model",
        "PREDICTION_AI_TIMEOUT_SECONDS": "8"
    }


def valid_prediction():
    return {
        "success": True,
        "prediction_id": "generated-id",
        "creator_context": {
            "niche": "fitness", "target_audience": "beginners", "primary_goal": "engagement",
            "content_language": "English", "preferred_content_format": "voiceover tutorial"
        },
        "content_strategy": {
            "recommended_topic": "A two-move band warmup",
            "recommended_concept": "Show two accessible warmup movements for a busy morning.",
            "reason": "The supplied analysis is a short resistance-band workout.",
            "target_audience": "Busy beginners",
            "content_format": "Voiceover tutorial",
            "suggested_duration_seconds": 25
        },
        "script": {
            "title": "Warm up anywhere",
            "duration_seconds": 25,
            "hook": "No time for a warmup? Try these two moves.",
            "scenes": [{
                "scene_number": 1, "start_seconds": 0, "end_seconds": 8,
                "visual_instructions": "Frame the band and demonstrate the first movement.",
                "spoken_dialogue_or_voiceover": "Start with a controlled pull-apart.",
                "on_screen_text": "Move 1: Pull-apart",
                "editing_and_transition_instructions": "Open on the movement; use a clean cut."
            }, {
                "scene_number": 2, "start_seconds": 8, "end_seconds": 25,
                "visual_instructions": "Demonstrate the second move, then show both moves in sequence.",
                "spoken_dialogue_or_voiceover": "Then add a light overhead press. Keep both movements comfortable.",
                "on_screen_text": "Save this warmup",
                "editing_and_transition_instructions": "Cut on movement; finish with a one-second hold."
            }],
            "background_music_direction": "Soft upbeat instrumental under clear voiceover.",
            "caption": "A quick two-move band warmup for busy mornings.",
            "call_to_action": "Save this for your next workout."
        },
        "upload_schedule": {
            "timezone": "Asia/Kolkata", "recommended_days": ["Tuesday", "Thursday"],
            "recommended_time_windows": [{
                "start_time": "18:00", "end_time": "20:00", "confidence": "low",
                "evidence_source": "general_estimate"
            }],
            "reasoning": "General estimate only; account activity data was not supplied.",
            "confidence": "low", "evidence_source": "general_estimate"
        },
        "hashtag_strategy": {
            "primary": [{"hashtag": "#fitness", "reason": "Matches the topic.", "relevance": "Broad fitness topic."}],
            "niche": [{"hashtag": "#bandworkout", "reason": "Describes the exercise.", "relevance": "Equipment-specific."}],
            "discovery": [{"hashtag": "#homeworkout", "reason": "Connects with the use case.", "relevance": "Home exercise audience."}],
            "reasoning": "Selected for topic and audience fit; no trend data was supplied."
        },
        "improvements": [{
            "area": "opening_hook", "recommendation": "Show the first movement in the opening frame.",
            "reason": "The analysis describes a short workout; an immediate demonstration fits the format.",
            "evidence_reference": "analysis.summary"
        }],
        "performance_forecast": {
            "status": "insufficient_historical_data", "estimated_views": None,
            "estimated_engagement_rate": None, "confidence": "low", "assumptions": [],
            "evidence_used": [], "explanation": "A single Reel is not enough for a numerical forecast."
        },
        "limitations": ["No account-specific posting history or audience activity data was supplied."]
    }


if __name__ == "__main__":
    unittest.main()
