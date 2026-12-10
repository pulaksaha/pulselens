"""Run one isolated Apify comment extraction and print its diagnostics."""

import argparse
import json
import logging

from backend.main import COMMENTS_LIMIT, extract_comments


DEFAULT_REEL_URL = "https://www.instagram.com/p/DfpVaW0OuL1/"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default=DEFAULT_REEL_URL)
    parser.add_argument("--limit", type=int, default=COMMENTS_LIMIT)
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Log each raw dataset item before comment filtering.",
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(levelname)s %(name)s: %(message)s",
    )

    result = extract_comments(args.url, args.limit)
    diagnostics = result["diagnostics"]
    output = {
        "actor_id": diagnostics["actor_id"],
        "run_id": diagnostics["run_id"],
        "run_status": diagnostics["run_status"],
        "run_status_message": diagnostics["run_status_message"],
        "requested_limit": diagnostics["requested_limit"],
        "default_dataset_id": diagnostics["default_dataset_id"],
        "dataset_item_count": diagnostics["dataset_item_count"],
        "actual_comment_count": diagnostics["actual_comment_count"],
        "pagination_completed": diagnostics["pagination_completed"],
        "termination_reason": diagnostics["termination_reason"],
        "errors": diagnostics["errors"],
        "unclassified_item_count": diagnostics["unclassified_item_count"],
        "comment_samples": result["comments"][:3],
    }
    print(json.dumps(output, ensure_ascii=False, indent=2, default=str))


if __name__ == "__main__":
    main()
