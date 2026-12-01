import re

from learned import RATE, clean
from claim_ranker import extract, conflict


ACCURACY_TASKS = {
    "c-mmlu": r"\bc[ -]?mmlu\b",
    "winogrande": r"\bwinogrande\b",
    "gsm8k": r"\bgsm8k\b",
    "humaneval": r"\bhuman[ -]?eval\b",
    "hellaswag": r"\bhellaswag\b",
    "swe-bench": r"\bswe[ -]?bench\b",
}
ACCURACY = re.compile(r"准确率|正确率|\baccuracy\b|\bpass@\d+")


def scopes(document):
    body = clean(document.get("summary"))
    title = clean(document.get("title"))
    value = body + " " + title
    tasks = {name for name, pattern in ACCURACY_TASKS.items() if re.search(pattern, value)}
    return {
        "accuracy": bool(ACCURACY.search(value) or tasks),
        "throughput": bool(re.search(RATE, value)),
        "tasks": tasks,
    }


def incompatible(left, right):
    a, b = scopes(left), scopes(right)
    if (a["accuracy"] and not a["throughput"] and b["throughput"] and not b["accuracy"]
            or b["accuracy"] and not b["throughput"] and a["throughput"] and not a["accuracy"]):
        return "一份材料只报告准确率，另一份只报告生成吞吐量；同一个数值不能当成同一次测量"
    if (a["accuracy"] and b["accuracy"] and not (a["throughput"] or b["throughput"])
            and len(a["tasks"]) == len(b["tasks"]) == 1 and a["tasks"].isdisjoint(b["tasks"])):
        return "两份材料的准确率来自不同且明确标注的基准任务"
    va, ma, engines_a, devices_a = extract(left)
    vb, mb, engines_b, devices_b = extract(right)
    if conflict(devices_a, devices_b):
        return "材料各自只标明了一种不同的测试设备，不据此推荐为同一次实测"
    if conflict(engines_a, engines_b):
        return "材料各自只标明了一种不同的运行框架，不据此推荐为同一次实测"
    return ""


def review_prediction(model, left, right):
    original = model.predict_details(left, right)
    if "版本号重合" in original["signals"] and not (extract(left)[0] & extract(right)[0]):
        original = {**original, "signals": [s for s in original["signals"] if s != "版本号重合"]}
    conflict = incompatible(left, right)
    if conflict and original["decision"] == "candidate":
        return {**original, "decision": "abstain", "signals": [*original["signals"], conflict]}
    return original
