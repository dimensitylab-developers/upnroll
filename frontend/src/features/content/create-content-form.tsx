"use client";

import { useActionState, useState } from "react";
import { createContentAction, type ContentActionState } from "./actions";
import { CONTENT_TYPE_LABELS, CONTENT_TYPE_OPTIONS } from "./content-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";

const initialState: ContentActionState = {};

export function CreateContentForm() {
  const [state, formAction, pending] = useActionState(createContentAction, initialState);
  const [type, setType] = useState<string>("FAQ");
  const isInstagram = type === "INSTAGRAM_UPDATE";

  return (
    <form action={formAction} className="space-y-4 max-w-lg">
      {state.error && <p className="text-sm text-primary">{state.error}</p>}
      <div>
        <Label className="mb-1.5 block">Type</Label>
        <input type="hidden" name="type" value={type} />
        <Select value={type} onValueChange={setType}>
          <SelectTrigger aria-label="Content type"><SelectValue /></SelectTrigger>
          <SelectContent>
            {CONTENT_TYPE_OPTIONS.map((t) => (
              <SelectItem key={t} value={t}>
                {CONTENT_TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label htmlFor="title" className="mb-1.5 block">
          {isInstagram ? "Update headline" : "Title / question"}
        </Label>
        <Input
          id="title"
          name="title"
          placeholder={isInstagram ? "e.g. New tournament reel is live on Instagram!" : undefined}
          required
        />
      </div>
      <div>
        <Label htmlFor="body" className="mb-1.5 block">
          {isInstagram ? "Instagram URL" : "Body / answer"}
        </Label>
        <Textarea
          id="body"
          name="body"
          placeholder={isInstagram ? "https://www.instagram.com/p/..." : undefined}
          required
          rows={isInstagram ? 2 : 4}
        />
        {type === "ANNOUNCEMENT" && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Formatting: wrap text in <code>**text**</code> to highlight; paste URLs (<code>https://...</code> or{" "}
            <code>www....</code>) or use <code>[Label](https://...)</code> / <code>[Rankings](/rankings)</code> for
            clickable links.
          </p>
        )}
        {isInstagram && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Paste the Instagram post, reel, or profile URL. Once published, it slides in from the right after the
            announcement popup is cut and docks into the header bar.
          </p>
        )}
      </div>
      <Button type="submit" disabled={pending} loading={pending}>{pending ? "Saving…" : "Create"}</Button>
    </form>
  );
}
