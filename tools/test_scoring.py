import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import holotest_server as hs


class TestScoringBulletproof(unittest.TestCase):
    def setUp(self):
        self.hub = hs.SessionHub()
        _, snap_a = self.hub.add_contestant("Alice")
        _, snap_b = self.hub.add_contestant("Bob")
        _, snap_c = self.hub.add_contestant("Cara")
        _, snap_d = self.hub.add_contestant("Dan")
        self.cid_a = next(c["id"] for c in snap_d["contestants"] if c["name"] == "Alice")
        self.cid_b = next(c["id"] for c in snap_d["contestants"] if c["name"] == "Bob")
        self.cid_c = next(c["id"] for c in snap_d["contestants"] if c["name"] == "Cara")
        self.cid_d = next(c["id"] for c in snap_d["contestants"] if c["name"] == "Dan")
        # Use a zero balance so the awards and wager limits are explicit below.
        for cid in (self.cid_a, self.cid_b, self.cid_c, self.cid_d):
            self.hub.adjust_credits(cid, -10000)
        self.hub.client_links["client-a"] = self.cid_a
        self.hub.client_links["client-b"] = self.cid_b
        self.hub.client_links["client-c"] = self.cid_c
        self.hub.client_links["client-d"] = self.cid_d

    def _by_id(self, snap, cid):
        return next(c for c in snap["contestants"] if c["id"] == cid)

    def test_holotest_scoring_and_idempotency(self):
        snap = self.hub.update_from_main("prompt", mode="holotest", item_id="speeder01", reset=True)
        rid = snap["roundId"]
        self.hub.submit_response("client-a", rid, "Speeder")
        self.hub.submit_response("client-b", rid, "Saber")

        snap = self.hub.update_from_main("reveal", mode="holotest", item_id="speeder01", correct_choice="Speeder")
        self.assertEqual(self._by_id(snap, self.cid_a)["credits"], 11000)
        self.assertEqual(self._by_id(snap, self.cid_a)["lastDelta"], 11000)
        self.assertEqual(self._by_id(snap, self.cid_a)["streak"], 1)
        self.assertEqual(self._by_id(snap, self.cid_b)["credits"], 0)
        self.assertEqual(self._by_id(snap, self.cid_b)["lastDelta"], 0)

        # Repeated reveal for same round must not double-score
        snap2 = self.hub.update_from_main("reveal", mode="holotest", item_id="speeder01", correct_choice="Speeder")
        self.assertEqual(self._by_id(snap2, self.cid_a)["credits"], 11000)

    def test_trivia_wager_lock_clamp_and_resolution(self):
        self.hub.adjust_credits(self.cid_a, 200)
        self.hub.adjust_credits(self.cid_b, 50)

        snap = self.hub.update_from_main("wager", mode="trivia", choices=["A", "B", "C", "D"], item_id="q1", reset=True)
        rid = snap["roundId"]

        # Reject boolean or negative wagers
        with self.assertRaises(ValueError):
            self.hub.submit_wager("client-a", rid, True)
        with self.assertRaises(ValueError):
            self.hub.submit_wager("client-a", rid, -10)

        # Clamp wagers to 20% of available credits.
        ok, _ = self.hub.submit_wager("client-a", rid, 150)
        self.assertTrue(ok)
        ok, _ = self.hub.submit_wager("client-b", rid, 999)
        self.assertTrue(ok)

        # Locked wager cannot be overwritten
        ok, _ = self.hub.submit_wager("client-a", rid, 0)
        self.assertFalse(ok)

        self.hub.update_from_main("prompt", mode="trivia", choices=["A", "B", "C", "D"], item_id="q1", reset=False)
        self.hub.submit_response("client-a", rid, "A")
        self.hub.submit_response("client-b", rid, "B")

        snap = self.hub.update_from_main("reveal", mode="trivia", item_id="q1", correct_choice="A")
        a = self._by_id(snap, self.cid_a)
        b = self._by_id(snap, self.cid_b)
        self.assertEqual(a["credits"], 200 + a["lastDelta"])
        self.assertEqual(a["lastDelta"], 1300)  # 1,000 + 40 wager, plus 25% fastest bonus
        self.assertEqual(a["lastResult"], "wager-win")
        self.assertEqual(b["credits"], 40)
        self.assertEqual(b["lastDelta"], -10)
        self.assertEqual(b["lastResult"], "wager-loss")

    def test_serenity_scoring_and_last_delta_reset(self):
        self.hub.adjust_credits(self.cid_d, 100)
        snap = self.hub.update_from_main("prompt", mode="serenity", item_id="s1", reset=True)
        rid = snap["roundId"]
        self.hub.submit_serenity("client-a", rid, 10000, 95.0)
        self.hub.submit_serenity("client-b", rid, 10050, 90.0)
        self.hub.submit_serenity("client-c", rid, 10100, 85.0)

        snap = self.hub.update_from_main("reveal", mode="serenity", item_id="s1")
        self.assertEqual(self._by_id(snap, self.cid_a)["credits"], 10000)
        self.assertEqual(self._by_id(snap, self.cid_a)["lastDelta"], 10000)
        self.assertEqual(self._by_id(snap, self.cid_b)["credits"], 5000)
        self.assertEqual(self._by_id(snap, self.cid_c)["credits"], 2000)
        self.assertEqual(self._by_id(snap, self.cid_d)["credits"], 100)
        self.assertEqual(self._by_id(snap, self.cid_d)["lastDelta"], 0)

    def test_emotion_final_never_negative_credits(self):
        snap = self.hub.update_from_main(
            "prompt",
            mode="emotion",
            item_id="e1",
            reset=True,
            emotion_config={"isFinal": True},
        )
        rid = snap["roundId"]
        # Alice earns, Bob & Cara steal from Alice -> Alice goes negative in emotion points
        self.hub.submit_emotion_action("client-a", rid, "earn")
        self.hub.submit_emotion_action("client-b", rid, "steal", self.cid_a)
        self.hub.submit_emotion_action("client-c", rid, "steal", self.cid_a)

        snap = self.hub.update_from_main("reveal", mode="emotion", item_id="e1", emotion_config={"isFinal": True})
        alice = self._by_id(snap, self.cid_a)
        self.assertGreaterEqual(alice["credits"], 0)
        self.assertEqual(alice["lastResult"], "emotion")

    def test_cantina_ranks_by_device_latency_not_arrival(self):
        cfg = {"target": {"x": 50, "y": 50, "r": 8}, "targetLabel": "Jake"}
        snap = self.hub.update_from_main("prompt", mode="cantina", reset=True, cantina_config=cfg)
        rid = snap["roundId"]
        # Arrival order: A (slow on-device), B (fast), C (miss), D (medium)
        self.hub.submit_cantina_tap("client-a", rid, 50, 50, latency_ms=2400)
        self.hub.submit_cantina_tap("client-b", rid, 52, 49, latency_ms=900)
        self.hub.submit_cantina_tap("client-c", rid, 10, 10, latency_ms=300)
        ok, _ = self.hub.submit_cantina_tap("client-d", rid, 47, 53, latency_ms=1500)
        self.assertTrue(ok)
        # Second tap is ignored
        ok, snap = self.hub.submit_cantina_tap("client-b", rid, 50, 50, latency_ms=1)
        self.assertFalse(ok)
        # No credits before reveal
        self.assertEqual(self._by_id(snap, self.cid_b)["credits"], 0)

        snap = self.hub.update_from_main("reveal", mode="cantina", cantina_config=cfg)
        self.assertEqual(snap["roundId"], rid)
        self.assertEqual(self._by_id(snap, self.cid_b)["credits"], 10000)
        self.assertEqual(self._by_id(snap, self.cid_d)["credits"], 5000)
        self.assertEqual(self._by_id(snap, self.cid_a)["credits"], 2000)
        self.assertEqual(self._by_id(snap, self.cid_c)["credits"], 0)
        self.assertEqual(self._by_id(snap, self.cid_b)["lastResult"], "correct")
        self.assertEqual(self._by_id(snap, self.cid_c)["lastResult"], "miss")
        self.assertEqual(self._by_id(snap, self.cid_b)["resultRoundId"], rid)
        places = {h["id"]: h["place"] for h in snap["cantinaHits"] if h["hit"]}
        self.assertEqual(places, {self.cid_b: 1, self.cid_d: 2, self.cid_a: 3})

        # Idempotent reveal
        snap = self.hub.update_from_main("reveal", mode="cantina", cantina_config=cfg)
        self.assertEqual(self._by_id(snap, self.cid_b)["credits"], 10000)


if __name__ == "__main__":
    unittest.main()
