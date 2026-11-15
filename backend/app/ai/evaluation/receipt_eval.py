"""Receipt extraction, SGR separation, and dual-pricing evaluation runner (Section 12.2)."""

from __future__ import annotations

import json
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Any

from app.ai.receipt.schemas import ExtractedReceiptPayload
from app.ai.receipt.validator import normalize_and_validate_extraction
from app.services.pricing_service import (
    ItemPriceInput,
    allocate_purchase_items_pricing,
    normalize_measurement,
)

FIXTURES_PATH = Path(__file__).with_name("receipt_fixtures.json")


@dataclass(frozen=True)
class ReceiptEvalReport:
    total_cases: int
    passed_cases: int
    failed_case_ids: list[str]
    accuracy: float


def load_receipt_ground_truth_fixtures(path: Path = FIXTURES_PATH) -> list[dict[str, Any]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    return list(raw)


def run_receipt_benchmark_suite(fixtures: list[dict[str, Any]]) -> ReceiptEvalReport:
    passed = 0
    failed_ids: list[str] = []

    for case in fixtures:
        case_id = str(case["id"])
        extracted = ExtractedReceiptPayload.model_validate(case["extracted_payload"])
        expected = case["expected"]

        draft, warnings = normalize_and_validate_extraction(extracted)
        warning_codes = {w.code for w in warnings}

        has_mismatch = bool(warning_codes)
        if has_mismatch != bool(expected["expects_needs_review"]):
            failed_ids.append(case_id)
            continue

        if len(draft.items) != int(expected["expected_product_item_count"]):
            failed_ids.append(case_id)
            continue

        if draft.container_deposit_total != Decimal(str(expected["expected_deposit_total"])):
            failed_ids.append(case_id)
            continue

        inputs: list[ItemPriceInput] = []
        for it in draft.items:
            _, std_qty = normalize_measurement(it.package_size, it.package_unit)
            inputs.append(
                ItemPriceInput(
                    quantity=it.quantity,
                    unit_price=it.unit_price,
                    discount_amount=it.discount_amount,
                    total_price=it.total_price,
                    standard_quantity=std_qty,
                )
            )
        priced = allocate_purchase_items_pricing(items=inputs, final_amount=draft.total)
        if (
            priced
            and sum((p.effective_total_price for p in priced), Decimal("0.00")) != draft.total
        ):
            failed_ids.append(case_id)
            continue

        if "expected_first_regular_std_price" in expected and priced:
            exp_std = Decimal(str(expected["expected_first_regular_std_price"]))
            if priced[0].regular_standard_unit_price != exp_std:
                failed_ids.append(case_id)
                continue

        passed += 1

    total = len(fixtures)
    return ReceiptEvalReport(
        total_cases=total,
        passed_cases=passed,
        failed_case_ids=failed_ids,
        accuracy=(passed / total) if total else 0.0,
    )
