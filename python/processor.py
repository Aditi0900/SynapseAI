#!/usr/bin/env python3
"""
Document processor using unstructured, pdfplumber, and pymupdf.

Reads a JSON line from stdin with { filePath, fileName, fileType }.
Writes a JSON line to stdout with extracted content.
"""

import sys
import json
import os
import tempfile


def process_with_unstructured(file_path, file_type):
    from unstructured.partition.auto import partition

    elements = partition(filename=file_path)
    text_parts = []
    tables = []
    element_list = []

    for el in elements:
        category = getattr(el, 'category', 'Unknown')
        text = str(el.text) if hasattr(el, 'text') and el.text else ''
        element_list.append({
            'type': category,
            'text': text,
        })
        if category == 'Table':
            tables.append(text)
        else:
            text_parts.append(text)

    return {
        'text': '\n\n'.join(text_parts),
        'tables': tables,
        'elements': element_list,
    }


def process_pdf_pdfplumber(file_path):
    import pdfplumber

    tables = []
    with pdfplumber.open(file_path) as pdf:
        for page in pdf.pages:
            extracted = page.extract_tables()
            if extracted:
                for table in extracted:
                    rows = []
                    for row in table:
                        cleaned = [str(cell) if cell is not None else '' for cell in row]
                        rows.append(' | '.join(cleaned))
                    tables.append('\n'.join(rows))
    return tables


def process_pdf_pymupdf(file_path, output_dir):
    import fitz

    doc = fitz.open(file_path)
    metadata = doc.metadata or {}
    if not isinstance(metadata, dict):
        metadata = {}

    images = []
    os.makedirs(output_dir, exist_ok=True)

    for page_num in range(len(doc)):
        page = doc[page_num]
        page_images = page.get_images(full=True)
        for img_idx, img in enumerate(page_images):
            xref = img[0]
            try:
                base_image = doc.extract_image(xref)
                image_bytes = base_image['image']
                image_ext = base_image['ext']
                img_filename = f'pdf_img_p{page_num + 1}_{img_idx}.{image_ext}'
                img_path = os.path.join(output_dir, img_filename)
                with open(img_path, 'wb') as f:
                    f.write(image_bytes)
                images.append({
                    'page': page_num + 1,
                    'index': img_idx,
                    'format': image_ext,
                    'path': img_path,
                    'size': len(image_bytes),
                })
            except Exception:
                pass

    doc.close()
    return metadata, images


def main():
    try:
        raw = sys.stdin.read()
        input_data = json.loads(raw)
    except (json.JSONDecodeError, Exception) as e:
        print(json.dumps({'error': f'Invalid input: {e}'}))
        sys.exit(0)

    file_path = input_data.get('filePath', '')
    file_name = input_data.get('fileName', '')
    file_type = input_data.get('fileType', '')

    if not file_path or not os.path.isfile(file_path):
        print(json.dumps({'error': 'File not found', 'filePath': file_path}))
        sys.exit(0)

    result = {
        'text': '',
        'tables': [],
        'metadata': {},
        'images': [],
        'elements': [],
        'file_name': file_name,
        'file_type': file_type,
    }

    try:
        if file_type == 'application/pdf':
            unstruct = process_with_unstructured(file_path, file_type)
            result['text'] = unstruct['text']
            result['tables'] = unstruct['tables']
            result['elements'] = unstruct['elements']

            pdfplumber_tables = process_pdf_pdfplumber(file_path)
            result['tables'].extend(pdfplumber_tables)

            output_dir = tempfile.mkdtemp(prefix='pdf_img_')
            metadata, images = process_pdf_pymupdf(file_path, output_dir)
            result['metadata'] = metadata
            result['images'] = images
        elif file_type.startswith('image/'):
            unstruct = process_with_unstructured(file_path, file_type)
            result['text'] = unstruct['text']
            result['elements'] = unstruct['elements']
            result['metadata'] = {'file_name': file_name, 'file_type': file_type}
        else:
            unstruct = process_with_unstructured(file_path, file_type)
            result['text'] = unstruct['text']
            result['tables'] = unstruct['tables']
            result['elements'] = unstruct['elements']
    except Exception as e:
        result['error'] = str(e)

    print(json.dumps(result))


if __name__ == '__main__':
    main()
