import { useMemo, useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  FileSpreadsheetIcon,
  Loader2Icon,
  PencilIcon,
  UploadIcon,
} from "lucide-react"
import { toast } from "sonner"

import { ButtonLink } from "@/components/shared/button-link"
import { PageHeader } from "@/components/shared/page-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ApiError, apiDownload, apiRequest, errorMessage } from "@/lib/api"
import { playerKeys } from "@/modules/players/api"
import { EditRowDialog } from "@/modules/excel-import/edit-row-dialog"
import type { FieldError, ImportPreview, ImportRecord, ImportRow } from "@/types/api"

type RowState = ImportRow & { included: boolean; edited: boolean }

function displayValue(value: ImportRecord[keyof ImportRecord]): string {
  return value === null || value === undefined || value === "" ? "—" : String(value)
}

export function ImportPage() {
  const fileRef = useRef<HTMLInputElement>(null)
  const client = useQueryClient()
  const [rows, setRows] = useState<RowState[]>([])
  const [fileName, setFileName] = useState<string | null>(null)
  const [onlyProblems, setOnlyProblems] = useState(false)
  const [editing, setEditing] = useState<RowState | null>(null)
  const [imported, setImported] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)

  const preview = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData()
      form.append("file", file)
      return apiRequest<ImportPreview>("/players/import/preview", { method: "POST", body: form })
    },
    onSuccess: (data) => {
      setRows(data.rows.map((row) => ({ ...row, included: true, edited: false })))
      setImported(null)
      setOnlyProblems(data.invalid_rows > 0)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const confirm = useMutation({
    mutationFn: (payload: RowState[]) =>
      apiRequest<{ imported: number }>("/players/import/confirm", {
        method: "POST",
        body: { rows: payload.map((row) => ({ row_number: row.row_number, data: row.data })) },
      }),
    onSuccess: (result) => {
      setImported(result.imported)
      setRows([])
      setFileName(null)
      void client.invalidateQueries({ queryKey: playerKeys.all })
      toast.success(`Imported ${result.imported} players`)
    },
    onError: (error) => {
      if (error instanceof ApiError && Array.isArray(error.details)) {
        const failures = new Map((error.details as ImportRow[]).map((row) => [row.row_number, row.errors]))
        setRows((current) =>
          current.map((row) => {
            const errors: FieldError[] = failures.get(row.row_number) ?? (row.included ? [] : row.errors)
            return { ...row, errors, is_valid: errors.length === 0, edited: false }
          }),
        )
        setOnlyProblems(true)
      }
      toast.error(errorMessage(error))
    },
  })

  const counts = useMemo(() => {
    const included = rows.filter((row) => row.included)
    return {
      total: rows.length,
      included: included.length,
      invalidIncluded: included.filter((row) => !row.is_valid && !row.edited).length,
      edited: rows.filter((row) => row.edited).length,
      invalid: rows.filter((row) => !row.is_valid).length,
    }
  }, [rows])

  const visibleRows = onlyProblems ? rows.filter((row) => !row.is_valid || row.edited) : rows

  const handleFile = (file: File | undefined) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      toast.error("Upload an .xlsx file created from the template")
      return
    }
    setFileName(file.name)
    preview.mutate(file)
    if (fileRef.current) fileRef.current.value = ""
  }

  const updateRow = (rowNumber: number, changes: Partial<RowState>) =>
    setRows((current) => current.map((row) => (row.row_number === rowNumber ? { ...row, ...changes } : row)))

  return (
    <div className="space-y-5">
      <PageHeader
        title="Import players from Excel"
        description="Download the template, fill it in, then upload it to preview and fix problems before importing."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Badge>1</Badge> Download the template
            </CardTitle>
            <CardDescription>
              Includes dropdowns for country, category and batting style, two sample rows and an instructions sheet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              onClick={() =>
                apiDownload("/players/template", "players_template.xlsx").catch((error) => toast.error(errorMessage(error)))
              }
            >
              <DownloadIcon /> players_template.xlsx
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Badge>2</Badge> Upload the completed file
            </CardTitle>
            <CardDescription>Up to 1,000 players and 5 MB per file. Nothing is saved until you confirm.</CardDescription>
          </CardHeader>
          <CardContent>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault()
                setDragging(false)
                handleFile(event.dataTransfer.files[0])
              }}
              className={`flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-sm transition-colors ${
                dragging ? "border-primary bg-primary/5" : "hover:border-primary/50"
              }`}
            >
              {preview.isPending ? (
                <Loader2Icon className="size-6 animate-spin text-primary" />
              ) : (
                <UploadIcon className="size-6 text-muted-foreground" />
              )}
              <span className="font-medium">{fileName ?? "Drop your .xlsx here or click to browse"}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(event) => handleFile(event.target.files?.[0])}
            />
          </CardContent>
        </Card>
      </div>

      {imported !== null && (
        <Alert>
          <CheckCircle2Icon />
          <AlertTitle>{imported} players imported</AlertTitle>
          <AlertDescription>
            They are now available to add to auction rooms.{" "}
            <ButtonLink to="/players" variant="link" className="h-auto p-0">
              View players
            </ButtonLink>
          </AlertDescription>
        </Alert>
      )}

      {rows.length > 0 && (
        <Card>
          <CardHeader className="gap-3">
            <CardTitle className="flex items-center gap-2">
              <Badge>3</Badge> Review and confirm
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="secondary">{counts.total} rows</Badge>
              <Badge variant="secondary" className="bg-success/15 text-success">
                {counts.total - counts.invalid} valid
              </Badge>
              {counts.invalid > 0 && <Badge variant="destructive">{counts.invalid} with errors</Badge>}
              {counts.edited > 0 && <Badge variant="outline">{counts.edited} edited, will be re-checked</Badge>}
              <label className="ml-auto flex items-center gap-2 text-muted-foreground">
                <Switch checked={onlyProblems} onCheckedChange={setOnlyProblems} size="sm" />
                Show only rows needing attention
              </label>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {counts.invalidIncluded > 0 && (
              <Alert variant="destructive">
                <AlertCircleIcon />
                <AlertTitle>Fix or exclude {counts.invalidIncluded} invalid row(s)</AlertTitle>
                <AlertDescription>
                  The import only runs when every included row is valid, so no bad data reaches your player pool.
                </AlertDescription>
              </Alert>
            )}
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">Use</TableHead>
                    <TableHead className="w-14">Row</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Base price</TableHead>
                    <TableHead className="min-w-64">Status</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleRows.map((row) => (
                    <TableRow key={row.row_number} className={row.included ? undefined : "opacity-50"}>
                      <TableCell>
                        <Checkbox
                          checked={row.included}
                          aria-label={`Include row ${row.row_number}`}
                          onCheckedChange={(checked) => updateRow(row.row_number, { included: Boolean(checked) })}
                        />
                      </TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">{row.row_number}</TableCell>
                      <TableCell className="font-medium">{displayValue(row.data.full_name)}</TableCell>
                      <TableCell>{displayValue(row.data.country)}</TableCell>
                      <TableCell>{displayValue(row.data.category)}</TableCell>
                      <TableCell className="tabular-nums">{displayValue(row.data.base_price)}</TableCell>
                      <TableCell className="whitespace-normal">
                        {row.edited ? (
                          <span className="text-xs text-muted-foreground">Edited, validated on import</span>
                        ) : row.is_valid ? (
                          <span className="flex items-center gap-1 text-xs text-success">
                            <CheckCircle2Icon className="size-3.5" /> Valid
                          </span>
                        ) : (
                          <ul className="space-y-0.5 text-xs text-destructive">
                            {row.errors.map((error, index) => (
                              <li key={index}>
                                <span className="font-medium">{error.field}</span>: {error.message}
                              </li>
                            ))}
                          </ul>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit row ${row.row_number}`} onClick={() => setEditing(row)}>
                          <PencilIcon />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setRows([])
                  setFileName(null)
                }}
              >
                Discard
              </Button>
              <Button
                disabled={counts.included === 0 || counts.invalidIncluded > 0 || confirm.isPending}
                onClick={() => confirm.mutate(rows.filter((row) => row.included))}
              >
                {confirm.isPending ? <Loader2Icon className="animate-spin" /> : <FileSpreadsheetIcon />}
                Import {counts.included} players
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <EditRowDialog
        row={editing}
        onOpenChange={(open) => !open && setEditing(null)}
        onSave={(data) => {
          if (editing) updateRow(editing.row_number, { data, edited: true, included: true })
          setEditing(null)
        }}
      />
    </div>
  )
}
