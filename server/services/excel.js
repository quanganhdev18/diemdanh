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

export function writeWorkbook(sheetName, rows) {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), sheetName)
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })
}
