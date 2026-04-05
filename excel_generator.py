import pandas as pd
import os
from openpyxl.styles import Font, Alignment, PatternFill
import uuid

class ExcelGenerator:
    def __init__(self, output_dir="downloads"):
        # We ensure "downloads" folder exists in whatever directory generator is run from
        self.output_dir = output_dir
        if not os.path.exists(output_dir):
            os.makedirs(output_dir)

    def generate(self, data, job_id=None):
        if not job_id:
            job_id = str(uuid.uuid4())
            
        file_path = os.path.join(self.output_dir, f"{job_id}.xlsx")
        
        # Convert list of dicts to DataFrame
        df = pd.DataFrame(data)
        
        # Standardize columns
        columns = [
            "name", "rent", "location", "address", "beds", "baths", "amenities", "listed_by", "source"
        ]
        # Reorder or add columns as needed
        df = df.reindex(columns=columns, fill_value="N/A")
        
        # Capitalize headers for display
        df.columns = [c.capitalize() for c in df.columns]
        
        # Write to Excel with styling
        with pd.ExcelWriter(file_path, engine='openpyxl') as writer:
            df.to_excel(writer, index=False, sheet_name='Rentals')
            
            # Access the workbook and sheet
            workbook = writer.book
            worksheet = writer.sheets['Rentals']
            
            header_font = Font(bold=True, color="FFFFFF")
            header_fill = PatternFill(start_color="4F81BD", end_color="4F81BD", fill_type="solid")
            header_alignment = Alignment(horizontal="center", vertical="center")
            
            for cell in worksheet[1]:
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = header_alignment
                
            for i, column in enumerate(df.columns):
                # Safely get max width
                try:
                    column_width = max(df[column].astype(str).map(len).max(), len(column))
                except:
                    column_width = 15
                worksheet.column_dimensions[chr(65 + i)].width = min(column_width + 2, 50)
                
        return file_path
