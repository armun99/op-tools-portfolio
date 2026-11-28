import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EXDIFF_PRICE_SOURCES,
  EXDIFF_PRICE_SOURCE_LABELS,
  type ExdiffSourceRow,
} from "../constants";

type SaveInput = {
  id: string;
  title: string;
  price_source: string;
  exchange_code: string;
  threshold: string;
  sources_threshold: string;
};

export function EditSourceDialog({
  open,
  onOpenChange,
  source,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: ExdiffSourceRow | null;
  onSave: (input: SaveInput) => Promise<void>;
}) {
  const [id, setId] = useState("");
  const [title, setTitle] = useState("");
  const [priceSource, setPriceSource] = useState<string>(EXDIFF_PRICE_SOURCES[0]);
  const [exchangeCode, setExchangeCode] = useState("");
  const [threshold, setThreshold] = useState("");
  const [sourcesThreshold, setSourcesThreshold] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!source) return;
    setId(source.id);
    setTitle(source.title);
    setPriceSource(source.price_source);
    setExchangeCode(source.exchange_code ?? "");
    setThreshold(source.threshold !== null ? String(source.threshold) : "");
    setSourcesThreshold(
      source.sources_threshold !== null ? String(source.sources_threshold) : "",
    );
  }, [source]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSave({
        id,
        title,
        price_source: priceSource,
        exchange_code: exchangeCode,
        threshold,
        sources_threshold: sourcesThreshold,
      });
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  if (!source) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="ltr" className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Edit {source.code}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-4">
            <div>
              <Label>ID</Label>
              <Input dir="ltr" value={id} onChange={(e) => setId(e.target.value)} required />
            </div>
            <div>
              <Label>Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div>
              <Label>Price source</Label>
              <Select value={priceSource} onValueChange={setPriceSource}>
                <SelectTrigger dir="ltr">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="ltr">
                  {EXDIFF_PRICE_SOURCES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {EXDIFF_PRICE_SOURCE_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Exchange code</Label>
              <Input
                dir="ltr"
                value={exchangeCode}
                onChange={(e) => setExchangeCode(e.target.value)}
                placeholder="Optional"
              />
            </div>
            <div>
              <Label>internal variation (%)</Label>
              <Input
                dir="ltr"
                type="number"
                step="0.01"
                min="0"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                placeholder="Empty = default 4%"
              />
            </div>
            <div>
              <Label>external variation (%)</Label>
              <Input
                dir="ltr"
                type="number"
                step="0.01"
                min="0"
                value={sourcesThreshold}
                onChange={(e) => setSourcesThreshold(e.target.value)}
                placeholder="Empty = default 5%"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
