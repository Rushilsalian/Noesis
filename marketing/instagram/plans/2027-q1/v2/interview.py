"""09:30 interview quizzes: existing quiz code/answer/why + the common wrong answer people give."""
WRONG = {
 "sql": {0: "true", 1: "0.5", 2: "a", 3: "NULL", 4: "2 | 2", 5: "true", 6: "NULL", 7: "0", 8: "3 | 3", 9: "false",
         10: "true", 11: "5", 12: "2027-03-01", 13: "an error", 14: "29", 15: "NULL", 16: "an error", 17: "512", 18: "5",
         19: "2", 20: "true", 21: "1", 22: "0", 23: "2", 24: "NULL", 25: "false", 26: "2147483648", 27: "11", 28: "an error",
         29: "ab", 30: "noe", 31: "7", 32: "an error", 33: "true", 34: "false", 35: "false", 36: "false", 37: "one row",
         38: "3", 39: "NULL", 40: "1", 41: "NULL", 42: "Infinity", 43: "true", 44: "true", 45: "an error", 46: "true",
         47: "0 | 1"},
 "py": {0: "True", 1: "3", 2: "[1, 2, 3]", 3: "[1]", 4: "False", 5: "{True: 'a', 1: 'b'}", 6: "True", 9: "['9', '10', '100']",
        11: "-4", 12: "-1", 13: "64", 14: "False", 15: "tuple", 16: "[[1, 0], [0, 0]]", 19: "an error", 22: "[]",
        23: "False", 24: "True", 25: "False", 26: "11", 29: "False", 31: "True", 33: "3.5 3.5", 35: "['a', 'b', 'c']",
        37: "an error", 39: "20", 40: "1000", 41: "[0, 1, 2]", 43: "0.13", 45: "True", 47: "-4", 49: "11", 55: "1",
        57: "int", 59: "1.01"},
 "js": {0: "0.3", 1: "an error", 2: "null", 3: "NaN", 4: "true", 5: "[ 9, 10, 100 ]", 6: "an error", 7: "8", 8: "true",
        9: "false", 10: "false", 11: "false", 12: "false", 13: "0", 14: "0", 16: "42", 17: "[ 1, 2, 3 ]", 18: "[ 1, 2, 3, 4 ]",
        19: "3", 20: "false", 23: "true", 25: "default", 27: "banana", 28: "number", 29: "0 1 2", 31: "true", 33: "0",
        35: '{"a":undefined,"b":1}', 37: "an error", 38: "-3", 41: "class", 46: "[ 2, 4, 6 ]", 47: "3", 49: "1 4 2 3",
        54: "NaN", 56: "an error"},
}
NAME = {"sql": "PostgreSQL", "py": "Python", "js": "JavaScript"}
Q = {"sql": "what does this return", "py": "what does this print", "js": "what does this print"}


def items():
    import json
    import sys
    from pathlib import Path
    here = Path(__file__).parent.parent / "viral"
    sys.path.insert(0, str(here))
    from quizzes import JS, PY, SQL
    ans = json.loads((here / "answers.json").read_text())
    bank = {"sql": SQL, "py": PY, "js": JS}
    seqs = {k: [(k, i) for i in sorted(WRONG[k])] for k in WRONG}
    out, order = [], ["sql", "py", "js"]
    while any(seqs.values()):
        for k in order:
            if seqs[k]:
                _, i = seqs[k].pop(0)
                code, why = bank[k][i]
                a, w = ans[f"{k}:{i}"], WRONG[k][i]
                assert a != w, (k, i)
                out.append({"lang": k, "qsrc": f"{k}:{i}", "code": code, "why": why, "answer": a, "wrong": w})
    return out
