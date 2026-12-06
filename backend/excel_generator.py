import os
import uuid
from typing import Dict, List, Optional

import pandas as pd
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter


_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _neutralize_formula_csv(val):
    """Neutralize spreadsheet formula triggers in CSV string cells."""
    if isinstance(val, str) and val.startswith(_FORMULA_PREFIXES):
        return "'" + val
    return val


def _force_literal_xlsx_cell(cell) -> None:
    """Prevent openpyxl from storing untrusted text starting with '=' or triggers as formulas."""
    if isinstance(cell.value, str) and cell.value.startswith(_FORMULA_PREFIXES):
        cell.data_type = "s"
        cell.number_format = "@"


class ExcelGenerator:
    def __init__(self, output_dir: str = "downloads"):
        self.output_dir = output_dir
        if not os.path.exists(output_dir):
            os.makedirs(output_dir, exist_ok=True)

    def _prepare_dataframe(self, data: List[Dict]) -> pd.DataFrame:
        rows = []
        for item in data:
            amenities = item.get("amenities", [])
            if isinstance(amenities, list):
                amenities_str = ", ".join(str(a) for a in amenities if a) or "N/A"
            else:
                amenities_str = str(amenities or "N/A")

            rows.append(
                {
                    "Name": item.get("name", "N/A"),
                    "Rent": item.get("rent", "N/A"),
                    "Numeric Rent": item.get("rent_value") or "",
                    "Beds (BHK)": item.get("beds", "N/A"),
                    "Baths": item.get("baths", "N/A"),
                    "Area": item.get("area_sqft", "N/A"),
                    "Furnishing": item.get("furnishing", "N/A"),
                    "Location": item.get("location", "N/A"),
                    "Address": item.get("address", "N/A"),
                    "Distance (km)": item.get("distance_km") if item.get("distance_km") is not None else "",
                    "Amenities": amenities_str,
                    "Listed By": item.get("listed_by", "N/A"),
                    "Property Type": item.get("property_type", "Apartment"),
                    "Source": item.get("source", "Web"),
                    "Listing URL": item.get("link", ""),
                    "AI Summary": item.get("ai_summary", ""),
                }
            )

        columns = [
            "Name",
            "Rent",
            "Numeric Rent",
            "Beds (BHK)",
            "Baths",
            "Area",
            "Furnishing",
            "Location",
            "Address",
            "Distance (km)",
            "Amenities",
            "Listed By",
            "Property Type",
            "Source",
            "Listing URL",
            "AI Summary",
        ]
        if not rows:
            return pd.DataFrame(columns=columns)
        return pd.DataFrame(rows, columns=columns)

    def generate(
        self,
        data: List[Dict],
        job_id: Optional[str] = None,
        metadata: Optional[Dict] = None,
    ) -> str:
        if not job_id:
            job_id = str(uuid.uuid4())

        file_path = os.path.join(self.output_dir, f"{job_id}.xlsx")
        df = self._prepare_dataframe(data)

        with pd.ExcelWriter(file_path, engine="openpyxl") as writer:
            df.to_excel(writer, index=False, sheet_name="Rentals")
            ws = writer.sheets["Rentals"]

            header_font = Font(bold=True, color="FFFFFF", size=11)
            header_fill = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid")
            header_align = Alignment(horizontal="center", vertical="center", wrap_text=True)
            zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
            thin_border = Border(
                left=Side(style="thin", color="E2E8F0"),
                right=Side(style="thin", color="E2E8F0"),
                top=Side(style="thin", color="E2E8F0"),
                bottom=Side(style="thin", color="E2E8F0"),
            )

            for cell in ws[1]:
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = header_align
                cell.border = thin_border
            ws.row_dimensions[1].height = 28

            url_col_idx = list(df.columns).index("Listing URL") + 1
            for row_idx in range(2, len(df) + 2):
                ws.row_dimensions[row_idx].height = 24
                for col_idx in range(1, len(df.columns) + 1):
                    cell = ws.cell(row=row_idx, column=col_idx)
                    _force_literal_xlsx_cell(cell)
                    cell.border = thin_border
                    cell.alignment = Alignment(vertical="center", wrap_text=True)
                    if row_idx % 2 == 1:
                        cell.fill = zebra_fill
                    if col_idx == url_col_idx and isinstance(cell.value, str) and cell.value.startswith(("http://", "https://")):
                        cell.hyperlink = cell.value
                        cell.font = Font(color="2563EB", underline="single")

            for i, col in enumerate(df.columns):
                col_letter = get_column_letter(i + 1)
                max_len = max([len(str(col))] + [len(str(v)) for v in df[col].tolist()]) if len(df) else len(col)
                ws.column_dimensions[col_letter].width = min(max(max_len + 3, 12), 46)

            ws.freeze_panes = "A2"
            if len(df) > 0:
                ws.auto_filter.ref = f"A1:{get_column_letter(len(df.columns))}{len(df) + 1}"

            # Summary sheet
            summary_rows = [
                ("Total Listings", len(data)),
                ("Location", (metadata or {}).get("location", "N/A")),
                ("Budget Range", f"{(metadata or {}).get('min_price', 0)} - {(metadata or {}).get('max_price', 'Any')}"),
                ("BHK Filter", (metadata or {}).get("bhk", "Any")),
                ("AI Engine", (metadata or {}).get("ai_provider_used", "heuristic")),
                ("AI Model", (metadata or {}).get("ai_model_used", "built-in")),
            ]
            summary_df = pd.DataFrame(summary_rows, columns=["Metric", "Value"])
            summary_df.to_excel(writer, index=False, sheet_name="Summary")
            sws = writer.sheets["Summary"]
            for row in sws.iter_rows(min_row=2):
                for cell in row:
                    _force_literal_xlsx_cell(cell)
            for cell in sws[1]:
                cell.font = header_font
                cell.fill = header_fill
            sws.column_dimensions["A"].width = 24
            sws.column_dimensions["B"].width = 48

        return file_path

    def generate_csv(self, data: List[Dict], job_id: str) -> str:
        file_path = os.path.join(self.output_dir, f"{job_id}.csv")
        df = self._prepare_dataframe(data)
        for col in df.columns:
            if df[col].dtype == object:
                df[col] = df[col].map(_neutralize_formula_csv)
        df.to_csv(file_path, index=False, encoding="utf-8-sig")
        return file_path
