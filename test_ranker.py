import unittest
from learned import vector,context
from train_ranker import prepare,threshold,fit
class TestRanker(unittest.TestCase):
    def test_inputs(self):
        a={"title":"测试 ZX-4","summary":"速度为35 km/s"}; b={"title":"ZX-4 mission test","summary":"speed of 35 km/s"}
        self.assertEqual(vector(a,b),vector(b,a)); self.assertEqual(vector(a,b),vector(dict(a,signals=["private"],url="https://example.net"),b))
        self.assertGreater(vector(a,b)[8],0); self.assertGreater(vector(a,dict(b,summary="speed of 30 km/s"))[9],0)
    def test_calibration(self):
        r=[("a","1","2",1,[]),("a","1","3",0,[])]
        self.assertEqual(threshold(r,[.8,.1]),.8); self.assertGreater(threshold(r,[.1,.8]),1)
    def test_holdout(self):
        def c(i,s): return {"id":i,"split":s,"documents":[{"id":"a","title":"same"}],"clusters":[["a"]]}
        with self.assertRaises(ValueError): prepare([c("a","train"),c("b","test")])
    def test_deterministic(self):
        rows=[("x",1,2,1,[.8]*13),("x",2,3,0,[.2]*13)]
        self.assertEqual(fit(rows),fit(rows))

    def test_decode_context(self):
        def d(rate,units="tok/s",gpu="RTX 5090",word="generation"):
            return {"summary":f"Qwen3.8-27B {gpu} {word} {rate} {units}"}
        self.assertEqual(context(d(23),d(23.1,"tokens/sec"))[:2],(1,0))
        self.assertEqual(context(d(23),d(31))[:2],(0,1))
        self.assertEqual(context(d(23),d(31,gpu="RTX 4090"))[:2],(0,0))
        self.assertEqual(context(d(23),d(31,word="prefill generation"))[:2],(0,0))
        self.assertEqual(context(d(23),d("23–31"))[:2],(0,0))
