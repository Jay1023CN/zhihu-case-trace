"""Synthetic citation ambiguity checks; no external sources or datasets."""
import unittest
from itertools import permutations

from engine import solve
from intake import analyze

A = "https://example.test/a?id=1"
B = "https://example.test/b?id=2"
R = "https://example.test/report"


def material(name, url, kind, summary=None):
    return {"title": "Synthetic observation " + name, "url": url,
            "kind": kind, "summary": summary or "Observation " + name}


def source_rows(refs, kind="report"):
    return [material("A", A, "original"),
            material("R", R, kind, "Cites " + " and ".join(refs) + " .")]


class AmbiguousCitationsTest(unittest.TestCase):
    def check(self, refs, grouped, kind="report"):
        result = analyze({"documents": source_rows(refs, kind)})
        self.assertEqual(result["groups"][0]["documents"],
                         ["input-1", "input-2"] if grouped else ["input-1"])
        self.assertEqual(result["unresolved"], [] if grouped else ["input-2"])
        self.assertEqual([(e["from"], e["to"], e["relation"]) for e in result["edges"]],
                         [("input-2", "input-1", "derived" if grouped else "reference")])

    def test_absent_other_target_not_discarded(self):
        for refs in ([A, B], [B, A], [A, A + "&spm=x", B]):
            with self.subTest(refs=refs):
                self.check(refs, False)

    def test_equivalent_links_one_target(self):
        for refs in ([A], [A, A], [A, "https://example.test/a?utm_source=x&id=%31"], [R, A]):
            with self.subTest(refs=refs):
                self.check(refs, True)

    def test_repost_and_mirror_multiple_targets(self):
        for kind in ("mirror", "repost"):
            with self.subTest(kind=kind):
                self.check([A, B], False, kind)

    def test_both_targets_loaded_no_forced_group(self):
        result = analyze({"documents": source_rows([A, B]) +
                         [material("B", B, "original")]})
        self.assertEqual([g["documents"] for g in result["groups"]], [["input-1"], ["input-3"]])
        self.assertEqual(result["unresolved"], ["input-2"])
        self.assertEqual({(e["to"], e["relation"]) for e in result["edges"]},
                         {("input-1", "reference"), ("input-3", "reference")})

    def test_ambiguous_report_cannot_anchor_followup(self):
        result = analyze({"documents": source_rows([A, B]) +
                         [material("S", "https://example.test/followup", "report",
                                   "Cites " + R + " .")]})
        self.assertEqual(result["groups"][0]["documents"], ["input-1"])
        self.assertEqual(result["unresolved"], ["input-2", "input-3"])
        self.assertEqual([e["relation"] for e in result["edges"]], ["reference", "reference"])

    def test_reference_library_retains_additional_known_link(self):
        known = {"id": "known-r", **material("R", R, "report"),
                 "refs": [{"url": B, "evidence": "Synthetic known citation"}]}
        rows = source_rows([A])
        result = analyze({"documents": rows}, reference_library=[known])
        self.assertEqual(result["groups"][0]["documents"], ["input-1"])
        self.assertEqual(result["unresolved"], ["input-2"])
        self.assertEqual(result["edges"][0]["relation"], "reference")

    def test_permutations_with_different_presence(self):
        a = {"id": "a", **material("A", A, "original")}
        b = {"id": "b", **material("B", B, "original")}
        r = {"id": "r", **material("R", R, "report"),
             "refs": [{"url": url, "evidence": "Synthetic link"} for url in (A, B)]}
        for docs in ([a, r], [a, b, r]):
            for order in permutations(docs):
                with self.subTest(order=[d["id"] for d in order]):
                    result, _ = solve({"documents": order})
                    self.assertEqual(result["unresolved"], ["r"])
                    self.assertEqual({tuple(g["documents"]) for g in result["groups"]},
                                     {(d["id"],) for d in docs if d["kind"] == "original"})
                    self.assertTrue(all(e["relation"] == "reference" for e in result["edges"]))

    def test_direct_engine_canonical_distinct_refs(self):
        # Curated/reference-library rows may already contain explicit refs rather
        # than coming through excerpt extraction.
        for urls, grouped in (([A, A + "&utm_source=x", R], True), ([A, B], False)):
            with self.subTest(urls=urls):
                docs = [{"id": "a", **material("A", A, "original")},
                        {"id": "r", **material("R", R, "report"),
                         "refs": [{"url": url, "evidence": "Synthetic link"} for url in urls]}]
                result, _ = solve({"documents": docs})
                self.assertEqual(result["groups"][0]["documents"], ["a", "r"] if grouped else ["a"])
                self.assertEqual(result["unresolved"], [] if grouped else ["r"])


if __name__ == "__main__":
    unittest.main()
