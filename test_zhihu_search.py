import unittest
from unittest.mock import patch

from zhihu_search import check_quota


class QuotaTests(unittest.TestCase):
    @patch("zhihu_search._get")
    def test_missing_is_not_zero(self, get):
        get.return_value = {"Code": 0, "Data": [{"APIID": "zhihu_search", "RemainingQuota": 0}]}
        self.assertEqual(check_quota("fixture"), {"zhihu_search": 0, "zhida_openai": None})
        get.assert_called_once_with("https://developer.zhihu.com/api/v1/quota",
                                    {"APIIDs": "zhihu_search,zhida_openai"}, "fixture")

    @patch("zhihu_search._get")
    def test_auth_error_is_not_empty_quota(self, get):
        get.return_value = {"Code": 20001}
        with self.assertRaisesRegex(ValueError, "20001"):
            check_quota("fixture")
