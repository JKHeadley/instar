"""Exercise the packaged snapshot code with deterministic Darwin process tables."""
import ctypes
import importlib.util
import sys
import unittest
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location("trial", sys.argv.pop(1))
trial = importlib.util.module_from_spec(spec)
with patch.object(ctypes, "CDLL"):
    spec.loader.exec_module(trial)


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        trial.coalition = lambda pid: 7
        trial.generation = lambda pid: 1
        trial.lib.proc_pidinfo.return_value = 16
        trial.live_counts = Mock(return_value=(1, 0))
        trial.list_pids = Mock(return_value=[41])
        clock = patch("time.monotonic", return_value=0)
        self.now = clock.start()
        self.addCleanup(clock.stop)

    def test_churn_discards_old_rows_even_if_population_size_is_unchanged(self):
        trial.live_counts.side_effect = [(1, 0), (2, 1), (2, 1), (2, 1)]
        trial.list_pids.side_effect = [[41], [42]]
        self.assertEqual([row["pid"] for row in trial.snapshot(7)], [42])

    def test_transient_incomplete_inventory(self):
        trial.list_pids.side_effect = [[], [], [43]]
        self.assertEqual(trial.snapshot(7)[0]["pid"], 43)

    def test_permanent_gap_fails_closed(self):
        trial.list_pids.return_value = []
        with self.assertRaisesRegex(ValueError, "unmeasurable"):
            trial.snapshot(7)
        self.assertEqual(trial.list_pids.call_count, 3)

    def test_no_retry_after_budget(self):
        trial.list_pids.return_value = []
        self.now.side_effect = [0, 0.25]
        with self.assertRaises(ValueError):
            trial.snapshot(7)
        self.assertEqual(trial.list_pids.call_count, 1)

    def test_stable_then_empty(self):
        self.assertEqual(trial.snapshot(7)[0]["pid"], 41)
        trial.live_counts.return_value = (1, 1)
        self.assertEqual(trial.snapshot(7), [])
        self.assertEqual(trial.list_pids.call_count, 1)

    def test_signal_path_stays_single_pass(self):
        trial.live_counts.return_value = (2, 0)
        self.assertEqual(len(trial.snapshot(7, require_complete=False)), 1)
        self.assertEqual(trial.live_counts.call_count, 1)

    def test_unrelated_errors_propagate(self):
        trial.list_pids.side_effect = ValueError("inventory truncated")
        with self.assertRaisesRegex(ValueError, "inventory truncated"):
            trial.snapshot(7)
        self.assertEqual(trial.list_pids.call_count, 1)


if __name__ == "__main__":
    unittest.main()
