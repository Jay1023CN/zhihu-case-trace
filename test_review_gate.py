import unittest

from learned import load_model
from review_gate import incompatible, review_prediction


class ReviewGateTest(unittest.TestCase):
    def rec(self, summary):
        return {"title": "Gemma 4 26B", "summary": summary}

    def test_same_digits_different_metric(self):
        speed = self.rec("Gemma 4 RTX 5090 generated 79.56 tok/s")
        quality = self.rec("Gemma 4 RTX 5090 achieved C-MMLU accuracy 79.56")
        result = review_prediction(load_model(), speed, quality)
        self.assertEqual(result["decision"], "abstain")
        self.assertIn("准确率", incompatible(speed, quality))

    def test_same_rate_words_different_units(self):
        speed = self.rec("79.56 tokens per second on DGX Spark")
        speed2 = self.rec("79.56 tok/s with MTP")
        self.assertEqual(incompatible(speed, speed2), "")

    def test_do_not_force_mixed_excerpt_conflict(self):
        mixed = self.rec("vLLM 79.56 tok/s, C-MMLU accuracy 75")
        accuracy = self.rec("C-MMLU accuracy 75")
        self.assertEqual(incompatible(mixed, accuracy), "")

    def test_different_accuracy_tasks(self):
        a = self.rec("Winogrande accuracy 79.56")
        b = self.rec("C-MMLU accuracy 79.56")
        self.assertIn("不同", incompatible(a, b))
