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

    def test_single_engines_differ(self):
        self.assertIn("框架", incompatible(self.rec("30 tokens/s using llama.cpp"), self.rec("30 tokens/s using vLLM")))

    def test_single_devices_differ(self):
        self.assertIn("设备", incompatible(self.rec("Jetson AGX Thor at 30 tok/s"), self.rec("RTX 5090 at 30 tok/s")))

    def test_multiple_hardware_is_not_a_clash(self):
        self.assertEqual(incompatible(self.rec("RTX 5090 and Jetson Thor"), self.rec("DGX Spark")), "")

    def test_decimal_measurement_not_explained_as_version(self):
        a=self.rec("success rate 77.1%")
        self.assertNotIn("版本号重合", review_prediction(load_model(),a,a)["signals"])
