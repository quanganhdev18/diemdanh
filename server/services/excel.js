import * as XLSX from 'xlsx'

// Trả về [{ name, rows }] cho cả .xlsx và .csv
export function readSheets(buffer) {
  const isZip = buffer[0] === 0x50 && buffer[1] === 0x4b
  const book = isZip
    ? XLSX.read(buffer, { type: 'buffer' })
    : XLSX.read(buffer.toString('utf8').replace(/^﻿/, ''), { type: 'string', raw: true })
  return book.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, raw: true, defval: '' }),
  }))
}

export function writeWorkbook(sheetName, rows, percentColumn = -1) {
  const book = XLSX.utils.book_new()
  const sheet=XLSX.utils.aoa_to_sheet(rows)
  if(percentColumn>=0)for(let r=1;r<rows.length;r++){
    sheet[XLSX.utils.encode_cell({r,c:percentColumn})].z='0.0%'
  }
  XLSX.utils.book_append_sheet(book, sheet, sheetName)
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })
}
