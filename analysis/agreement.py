"""
Research question: when technical correctness is graded independently of delivery,
how closely does rubric-based AI grading agree with human grading?

Input: the long-format CSV from GET /admin/export/criterion-scores.csv
       columns: answer_id, participant, question_slug, track, rubric_version,
                criterion_key, max_points, rater, points      (rater = "ai" or a grader id)

Usage:
  python agreement.py data/criterion-scores.csv          # real pilot data
  python agreement.py --demo                             # synthetic data, to test the pipeline
  python agreement.py data/criterion-scores.csv --exclude P01,P02   # drop team test sessions

Outputs (to analysis/out/): summary.csv, per_track.csv, per_criterion.csv, disagreements.csv,
verdict.txt, bland_altman_*.png
Totals are % of each question's maximum. The plan behind these numbers is docs/analysis-plan.md.
"""
from __future__ import annotations

import argparse
import itertools
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.metrics import cohen_kappa_score

OUT = Path(__file__).parent / "out"


def icc_2_1(scores: np.ndarray) -> float:
    """ICC(2,1): two-way random effects, absolute agreement, single rater (Shrout & Fleiss 1979).
    scores: n_subjects x k_raters"""
    n, k = scores.shape
    if n < 2:
        return float("nan")
    grand = scores.mean()
    ss_rows = k * ((scores.mean(axis=1) - grand) ** 2).sum()
    ss_cols = n * ((scores.mean(axis=0) - grand) ** 2).sum()
    ss_total = ((scores - grand) ** 2).sum()
    ss_err = ss_total - ss_rows - ss_cols
    msr, msc = ss_rows / (n - 1), ss_cols / (k - 1)
    mse = ss_err / ((n - 1) * (k - 1))
    denom = msr + (k - 1) * mse + k * (msc - mse) / n
    return float((msr - mse) / denom) if denom else float("nan")


def weighted_kappa(a: pd.Series, b: pd.Series) -> float:
    if len(a) == 0:
        return float("nan")
    # scores can be in 0.5 steps -> map to integer categories
    a2, b2 = (a * 2).round().astype(int), (b * 2).round().astype(int)
    if a2.nunique() == 1 and b2.nunique() == 1:
        return 1.0 if (a2 == b2).all() else float("nan")
    return float(cohen_kappa_score(a2, b2, weights="quadratic"))


def bootstrap_ci(totals: pd.DataFrame, crit: pd.DataFrame, r1: str, r2: str, n: int = 1000, seed: int = 1):
    """95% CI by resampling answers (not criteria), so criteria of one answer stay together."""
    t = totals[[r1, r2]].dropna()
    c = crit[[r1, r2]].dropna()
    ids = t.index.to_numpy()
    if len(ids) < 5:
        return {}
    rng = np.random.default_rng(seed)
    by_answer = {a: g for a, g in c.groupby(level=0)}
    icc, kap = [], []
    for _ in range(n):
        pick = rng.choice(ids, size=len(ids), replace=True)
        icc.append(icc_2_1(t.loc[pick].to_numpy()))
        cc = pd.concat([by_answer[a] for a in pick if a in by_answer])
        kap.append(weighted_kappa(cc[r1], cc[r2]))
    lo_hi = lambda xs: np.nanpercentile(xs, [2.5, 97.5]) if np.isfinite(xs).any() else [np.nan, np.nan]
    (i_lo, i_hi), (k_lo, k_hi) = lo_hi(np.array(icc)), lo_hi(np.array(kap))
    return {"icc_ci_low": i_lo, "icc_ci_high": i_hi, "kappa_ci_low": k_lo, "kappa_ci_high": k_hi}


def pair_stats(totals: pd.DataFrame, crit: pd.DataFrame, r1: str, r2: str, ci: bool = False) -> dict:
    t = totals[[r1, r2]].dropna()
    c = crit[[r1, r2]].dropna()
    diff = t[r1] - t[r2]
    return {
        "pair": f"{r1} vs {r2}",
        "n_answers": len(t),
        "icc_2_1_total": icc_2_1(t.to_numpy()),
        "spearman_total": float(spearmanr(t[r1], t[r2]).statistic) if len(t) > 2 else float("nan"),
        "mean_abs_diff_total_pct": float(diff.abs().mean()),
        "mean_bias_pct": float(diff.mean()),
        "loa_low_pct": float(diff.mean() - 1.96 * diff.std()) if len(t) > 1 else float("nan"),
        "loa_high_pct": float(diff.mean() + 1.96 * diff.std()) if len(t) > 1 else float("nan"),
        "exact_match_criterion": float((c[r1] == c[r2]).mean()) if len(c) else float("nan"),
        "weighted_kappa_criterion": weighted_kappa(c[r1], c[r2]),
        **(bootstrap_ci(totals, crit, r1, r2) if ci else {}),
    }


def bland_altman(totals: pd.DataFrame, r1: str, r2: str) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    t = totals[[r1, r2]].dropna()
    if len(t) < 2:
        return  # not enough answers graded by both
    mean, diff = t.mean(axis=1), t[r1] - t[r2]
    md, sd = diff.mean(), diff.std()
    fig, ax = plt.subplots(figsize=(6, 4))
    ax.scatter(mean, diff, alpha=0.7)
    for y, style in [(md, "-"), (md + 1.96 * sd, "--"), (md - 1.96 * sd, "--")]:
        ax.axhline(y, linestyle=style, color="gray")
    ax.set_xlabel("Mean of total scores (% of max)")
    ax.set_ylabel(f"{r1} - {r2} (percentage points)")
    ax.set_title(f"Bland-Altman: {r1} vs {r2}")
    fig.tight_layout()
    fig.savefig(OUT / f"bland_altman_{r1}_vs_{r2}.png".replace(" ", "_"), dpi=150)
    plt.close(fig)


def verdict(summary: pd.DataFrame, humans: list[str]) -> str:
    """The main comparison from docs/analysis-plan.md: the AI counts as comparable to a human
    grader if its ICC and kappa with EACH human are no more than 0.10 below the human-vs-human values."""
    if len(humans) < 2:
        return "Not enough human graders for a verdict."
    base = summary[summary.pair == f"{humans[0]} vs {humans[1]}"].iloc[0]
    lines = [f"Human baseline ({base.pair}): ICC {base.icc_2_1_total:.2f}, kappa {base.weighted_kappa_criterion:.2f}"]
    ok = True
    for h in humans:
        row = summary[summary.pair == f"ai vs {h}"].iloc[0]
        icc_gap = base.icc_2_1_total - row.icc_2_1_total
        kap_gap = base.weighted_kappa_criterion - row.weighted_kappa_criterion
        good = icc_gap <= 0.10 and kap_gap <= 0.10
        ok = ok and good
        lines.append(
            f"ai vs {h}: ICC {row.icc_2_1_total:.2f} ({icc_gap:+.2f} below baseline), "
            f"kappa {row.weighted_kappa_criterion:.2f} ({kap_gap:+.2f} below baseline) -> {'within 0.10' if good else 'more than 0.10 below'}"
        )
    lines.append("VERDICT: " + ("comparable to a human grader" if ok else "not comparable by the 0.10 rule (report how far below)"))
    return "\n".join(lines)


def disagreements(crit: pd.DataFrame, df: pd.DataFrame, humans: list[str], top: int = 10) -> pd.DataFrame:
    """Criteria where the AI is furthest from the humans' average. For the discussion section only;
    nothing is dropped from the analysis because of this list."""
    c = crit.dropna(subset=["ai", *humans]).copy()
    c["human_mean"] = c[humans].mean(axis=1)
    c["ai_minus_humans"] = c["ai"] - c["human_mean"]
    info = df.drop_duplicates(["answer_id", "criterion_key"]).set_index(["answer_id", "criterion_key"])
    c = c.join(info[["question_slug", "track", "max_points"]])
    c = c.reindex(c.ai_minus_humans.abs().sort_values(ascending=False).index)
    return c.head(top).reset_index()[["answer_id", "track", "question_slug", "criterion_key", "max_points", "ai", *humans, "ai_minus_humans"]]


def pool_humans(df: pd.DataFrame) -> pd.DataFrame:
    """CT-31 uses three graders and each answer gets two of them (nobody grades their own question).
    Per-grader pairs would then share only a few answers, so we relabel the two human grades of each
    answer as human_1 and human_2 (in grader-id order) and compare those, as the plan does for A and B."""
    humans = df[df.rater != "ai"]
    order = humans.drop_duplicates(["answer_id", "rater"]).sort_values(["answer_id", "rater"])
    order["slot"] = order.groupby("answer_id").cumcount() + 1
    extra = order[order.slot > 2]
    if len(extra):
        print(f"WARNING: {extra.answer_id.nunique()} answers have more than two human grades; only the first two are used")
    label = order[order.slot <= 2].set_index(["answer_id", "rater"]).slot.map(lambda k: f"human_{k}")
    h = humans.join(label, on=["answer_id", "rater"], how="inner")
    h["rater"] = h["slot"]
    return pd.concat([df[df.rater == "ai"], h.drop(columns="slot")], ignore_index=True)


def analyse(df: pd.DataFrame) -> None:
    OUT.mkdir(exist_ok=True)
    if df.loc[df.rater != "ai", "rater"].nunique() > 2:
        print("More than two human graders: pooling into human_1 / human_2 per answer (see pool_humans)")
        df = pool_humans(df)
    raters = sorted(df.rater.unique(), key=lambda r: (r != "ai", r))
    humans = [r for r in raters if r != "ai"]
    if not humans:
        n = df.answer_id.nunique()
        print(f"No human grades yet ({n} answers have AI scores only). Nothing to compare.")
        print("Finish human grading on the Grader page, export again, then re-run this script.")
        return
    if len(humans) < 2:
        print("WARNING: fewer than 2 human raters - human-human agreement cannot be computed.")

    crit = df.pivot_table(index=["answer_id", "criterion_key"], columns="rater", values="points")
    # totals as a percentage of the question's maximum, so 4-, 6- and 10-point questions compare fairly
    max_total = df.drop_duplicates(["answer_id", "criterion_key"]).groupby("answer_id").max_points.sum()
    totals = df.groupby(["answer_id", "rater"]).points.sum().unstack().div(max_total, axis=0) * 100
    tracks = df.drop_duplicates("answer_id").set_index("answer_id").track

    pairs = list(itertools.combinations(humans, 2)) + [("ai", h) for h in humans]
    summary = pd.DataFrame([pair_stats(totals, crit, a, b, ci=True) for a, b in pairs])
    summary.to_csv(OUT / "summary.csv", index=False)
    print("\n=== Overall agreement ===")
    print(summary.round(3).to_string(index=False))

    rows = []
    for track, ids in tracks.groupby(tracks).groups.items():
        tt = totals.loc[totals.index.intersection(ids)]
        cc = crit.loc[crit.index.get_level_values(0).isin(ids)]
        for a, b in pairs:
            rows.append({"track": track, **pair_stats(tt, cc, a, b)})
    per_track = pd.DataFrame(rows)
    per_track.to_csv(OUT / "per_track.csv", index=False)
    print("\n=== Per track ===")
    print(per_track[["track", "pair", "n_answers", "icc_2_1_total", "weighted_kappa_criterion"]].round(3).to_string(index=False))

    per_crit = (
        crit.reset_index()
        .assign(question=lambda d: d.answer_id.map(df.drop_duplicates("answer_id").set_index("answer_id").question_slug))
        .groupby(["question", "criterion_key"])
        .apply(lambda g: pd.Series({f"match_{a}_vs_{b}": (g[a] == g[b]).mean() for a, b in pairs if a in g and b in g}),
               include_groups=False)
    )
    per_crit.to_csv(OUT / "per_criterion.csv")

    if len(humans) >= 2 and "ai" in crit:
        v = verdict(summary, humans)
        (OUT / "verdict.txt").write_text(v + "\n")
        print("\n=== Main comparison (analysis plan) ===")
        print(v)
        worst = disagreements(crit, df, humans)
        worst.to_csv(OUT / "disagreements.csv", index=False)
        print("\n=== Biggest AI vs human differences (criterion level) ===")
        print(worst.round(2).to_string(index=False))

    for a, b in pairs:
        bland_altman(totals, a, b)
    print(f"\nWrote results to {OUT}/")


def synthetic(n_answers: int = 45, seed: int = 7) -> pd.DataFrame:
    """Two humans who mostly agree, and an AI that agrees slightly less."""
    rng = np.random.default_rng(seed)
    rows = []
    tracks = ["DSA", "COMPLEXITY", "OOD", "SYSTEMS"]
    for i in range(n_answers):
        track = tracks[i % 4]
        for c, maxp in [("c1", 2), ("c2", 1), ("c3", 1)]:
            truth = rng.choice(np.arange(0, maxp + 0.5, 0.5))
            for rater, noise in [("grader_a", 0.25), ("grader_b", 0.25), ("ai", 0.4)]:
                p = np.clip(np.round((truth + rng.normal(0, noise)) * 2) / 2, 0, maxp)
                rows.append(dict(answer_id=f"a{i}", participant=f"P{i % 15:02d}", question_slug=f"{track.lower()}-q{i % 7}",
                                 track=track, rubric_version=1, criterion_key=c, max_points=maxp, rater=rater, points=p))
    return pd.DataFrame(rows)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("csv", nargs="?")
    ap.add_argument("--demo", action="store_true")
    ap.add_argument("--exclude", default="", help="participant codes to drop, e.g. P01,P02 (team tests)")
    args = ap.parse_args()
    drop = [c.strip() for c in args.exclude.split(",") if c.strip()]
    if args.demo:
        analyse(synthetic())
    elif args.csv:
        data = pd.read_csv(args.csv)
        if drop:
            before = data["answer_id"].nunique()
            data = data[~data["participant"].isin(drop)]
            print(f"Excluded {', '.join(drop)}: {before - data['answer_id'].nunique()} answers dropped")
        analyse(data)
    else:
        ap.error("pass a CSV path or --demo")
