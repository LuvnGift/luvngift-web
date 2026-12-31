'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { trackedLink } from './sources-stats';

/** Ready-made sources, so the same channel is always spelled the same way. */
const PRESETS = [
  { label: 'Instagram post / bio', source: 'instagram', medium: 'social' },
  { label: 'Instagram ad', source: 'instagram', medium: 'paid' },
  { label: 'Facebook ad', source: 'facebook', medium: 'paid' },
  { label: 'WhatsApp', source: 'whatsapp', medium: 'social' },
  { label: 'TikTok', source: 'tiktok', medium: 'social' },
  { label: 'Email', source: 'email', medium: 'email' },
  { label: 'Partner / community', source: '', medium: 'referral' },
];

/**
 * Builds a link with UTM tags. Links shared in WhatsApp, by text, or from an
 * app arrive with no referrer and would otherwise count as "direct": a tag is
 * the only way to see them.
 */
export function TrackedLinkBuilder() {
  const [path, setPath] = useState('/');
  const [source, setSource] = useState('instagram');
  const [medium, setMedium] = useState('social');
  const [campaign, setCampaign] = useState('');
  const [content, setContent] = useState('');
  const link = trackedLink({ path, source, medium, campaign, content });

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy. Select the link and copy it.');
    }
  };

  return (
    <section className="rounded-lg border bg-card p-4 space-y-4">
      <div>
        <h2 className="font-semibold">Make a tracked link</h2>
        <p className="text-xs text-muted-foreground">
          Use one for every link you post or send, so its visitors show up under its own name above.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <Button
            key={p.label}
            type="button"
            size="sm"
            variant={p.source === source && p.medium === medium ? 'default' : 'outline'}
            onClick={() => {
              setSource(p.source);
              setMedium(p.medium);
            }}
          >
            {p.label}
          </Button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field id="tl-path" label="Page (path)" value={path} onChange={setPath} placeholder="/occasions/valentines" />
        <Field id="tl-source" label="Source" value={source} onChange={setSource} placeholder="instagram" />
        <Field id="tl-medium" label="Medium" value={medium} onChange={setMedium} placeholder="social" />
        <Field id="tl-campaign" label="Campaign" value={campaign} onChange={setCampaign} placeholder="valentines-2027" />
        <Field id="tl-content" label="Variant (optional)" value={content} onChange={setContent} placeholder="reel-1" />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <code className="flex-1 break-all rounded bg-muted px-3 py-2 text-xs">
          {link ?? 'Add a source, and a page starting with /'}
        </code>
        <Button type="button" onClick={copy} disabled={!link}>
          Copy link
        </Button>
      </div>
    </section>
  );
}

function Field({
  id, label, value, onChange, placeholder,
}: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}
