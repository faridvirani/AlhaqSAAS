param(
  [Parameter(Mandatory = $true)]
  [string]$Source,

  [string]$Output = "lib/curriculum-data.json"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Get-ColumnNumber([string]$reference) {
  $letters = $reference -replace "\d", ""
  $number = 0
  foreach ($character in $letters.ToCharArray()) {
    $number = ($number * 26) + ([int][char]$character - [int][char]"A" + 1)
  }
  return $number
}

$archive = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path $Source))

try {
  function Read-ArchiveXml([string]$entryName) {
    $entry = $archive.GetEntry($entryName)
    if (-not $entry) {
      return $null
    }

    $stream = $entry.Open()
    try {
      $reader = [IO.StreamReader]::new($stream)
      try {
        return [xml]$reader.ReadToEnd()
      }
      finally {
        $reader.Dispose()
      }
    }
    finally {
      $stream.Dispose()
    }
  }

  $sharedStrings = @()
  $sharedStringsXml = Read-ArchiveXml "xl/sharedStrings.xml"
  if ($sharedStringsXml) {
    foreach ($item in $sharedStringsXml.SelectNodes('//*[local-name()="si"]')) {
      $parts = @($item.SelectNodes('.//*[local-name()="t"]') | ForEach-Object { $_.InnerText })
      $sharedStrings += ($parts -join "")
    }
  }

  function Get-CellValue($cell) {
    $type = $cell.GetAttribute("t")
    if ($type -eq "s") {
      $valueNode = $cell.SelectSingleNode('./*[local-name()="v"]')
      if ($valueNode) {
        return $sharedStrings[[int]$valueNode.InnerText]
      }
      return ""
    }

    if ($type -eq "inlineStr") {
      return (@($cell.SelectNodes('.//*[local-name()="t"]') | ForEach-Object { $_.InnerText }) -join "")
    }

    $value = $cell.SelectSingleNode('./*[local-name()="v"]')
    if ($value) {
      return $value.InnerText
    }
    return ""
  }

  $workbookXml = Read-ArchiveXml "xl/workbook.xml"
  $relationshipsXml = Read-ArchiveXml "xl/_rels/workbook.xml.rels"
  $targets = @{}
  foreach ($relationship in $relationshipsXml.SelectNodes('//*[local-name()="Relationship"]')) {
    $targets[$relationship.GetAttribute("Id")] = $relationship.GetAttribute("Target")
  }

  $classes = @()
  foreach ($sheet in $workbookXml.SelectNodes('//*[local-name()="sheet"]')) {
    $sheetName = $sheet.GetAttribute("name")
    if ($sheetName -eq "Reporting") {
      continue
    }

    $relationshipId = $sheet.GetAttribute(
      "id",
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    )
    $target = $targets[$relationshipId] -replace '^/', ''
    if ($target -notmatch '^xl/') {
      $target = "xl/" + $target.TrimStart('.', '/')
    }

    $sheetXml = Read-ArchiveXml $target
    $rowsByNumber = @{}
    foreach ($rowNode in $sheetXml.SelectNodes('//*[local-name()="sheetData"]/*[local-name()="row"]')) {
      $cells = @{}
      foreach ($cell in $rowNode.SelectNodes('./*[local-name()="c"]')) {
        $columnNumber = Get-ColumnNumber $cell.GetAttribute("r")
        $cells[$columnNumber] = (Get-CellValue $cell).Trim()
      }
      $rowsByNumber[[int]$rowNode.GetAttribute("r")] = $cells
    }

    $header = $rowsByNumber[9]
    $monthColumns = 3..12 | ForEach-Object {
      [ordered]@{
        key = "c$_"
        label = $header[$_]
      }
    }
    $internalColumns = 13..21 | Where-Object { $header[$_] } | ForEach-Object {
      [ordered]@{
        key = "c$_"
        label = $header[$_]
      }
    }

    $curriculumRows = @()
    $currentGroup = ""
    foreach ($rowNumber in ($rowsByNumber.Keys | Sort-Object)) {
      if ($rowNumber -lt 10) {
        continue
      }

      $row = $rowsByNumber[$rowNumber]
      $groupValue = $row[1]
      $topic = $row[2]
      if ($groupValue) {
        $currentGroup = $groupValue
      }

      $values = [ordered]@{}
      foreach ($column in 3..21) {
        if ($row[$column]) {
          $values["c$column"] = $row[$column]
        }
      }

      if (-not $groupValue -and -not $topic -and $values.Count -eq 0) {
        continue
      }

      $curriculumRows += [ordered]@{
        row = $rowNumber
        group = if ($groupValue) { $groupValue } else { $currentGroup }
        startsGroup = [bool]$groupValue
        topic = if ($topic) { $topic } else { "" }
        values = $values
      }
    }

    $classTitle = $rowsByNumber[3][1]
    $classes += [ordered]@{
      id = ($sheetName.ToLowerInvariant() -replace '[^a-z0-9]+', '-').Trim('-')
      sheetName = $sheetName
      title = if ($classTitle) { $classTitle } else { $sheetName }
      groupLabel = if ($header[1]) { $header[1] } else { "Theme / Unit" }
      topicLabel = if ($header[2]) { $header[2] } else { "Name of Topic" }
      months = $monthColumns
      internalColumns = $internalColumns
      rows = $curriculumRows
    }
  }

  $result = [ordered]@{
    source = [IO.Path]::GetFileName($Source)
    academicYear = "2025-26"
    markingKey = [ordered]@{
      IP = "In Progress"
      C = "Complete"
    }
    classes = $classes
  }

  $destination = [IO.Path]::GetFullPath((Join-Path (Get-Location) $Output))
  [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destination)) | Out-Null
  $json = $result | ConvertTo-Json -Depth 12
  [IO.File]::WriteAllText($destination, $json, [Text.UTF8Encoding]::new($false))

  $classes | ForEach-Object {
    Write-Output ("{0}: {1} curriculum rows" -f $_.sheetName, $_.rows.Count)
  }
}
finally {
  $archive.Dispose()
}
