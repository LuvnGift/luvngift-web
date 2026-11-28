'use client';

import { useState } from 'react';
import { FileText, Send } from 'lucide-react';
import {
  usePolicyNotice,
  usePolicyNoticePreview,
  useSendPolicyNotice,
  useSendPolicyNoticeTest,
} from '@/hooks/use-marketing';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';

/**
 * The one-time "we've updated our Privacy Policy" email to every verified
 * customer. It is a service notice: it tells people what changed and links
 * the policy, and deliberately has no sign-up button (asking for marketing
 * consent by email is itself marketing). People answer the in-app question.
 *
 * Each customer gets it once; pressing Send again after a restart carries on
 * with whoever is left.
 */
export function PolicyNoticeCard() {
  const { data, isLoading, isError } = usePolicyNotice();
  const [showPreview, setShowPreview] = useState(false);
  const preview = usePolicyNoticePreview(showPreview);
  const sendTest = useSendPolicyNoticeTest();
  const send = useSendPolicyNotice();

  const start = () => {
    if (!data) return;
    const ok = confirm(
      `Email the Privacy Policy notice to ${data.remaining} verified ${data.remaining === 1 ? 'customer' : 'customers'}? Each person gets it once.`,
    );
    if (ok) send.mutate();
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          <CardTitle>Privacy Policy update notice</CardTitle>
        </div>
        <CardDescription>
          A one-time email telling every verified customer the Privacy Policy changed, with a link to read it.
          It does not sign anyone up: customers choose the weekly email on the site.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <Spinner />
        ) : isError || !data ? (
          <p className="text-sm text-muted-foreground">The notice status could not be loaded.</p>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Verified customers</dt>
                <dd className="text-lg font-semibold tabular-nums">{data.eligible}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Sent</dt>
                <dd className="text-lg font-semibold tabular-nums">{data.sent}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Still to send</dt>
                <dd className="text-lg font-semibold tabular-nums">{data.remaining}</dd>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground">
              Announces the policy dated {data.updatedOn}.
              {data.running && ' Sending now, about 100 emails a minute. This updates on its own.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowPreview((v) => !v)}>
                {showPreview ? 'Hide preview' : 'Preview'}
              </Button>
              <Button variant="outline" size="sm" onClick={() => sendTest.mutate()} disabled={sendTest.isPending}>
                {sendTest.isPending ? 'Sending…' : 'Send a test to me'}
              </Button>
              <Button size="sm" onClick={start} disabled={send.isPending || data.running || data.remaining === 0}>
                <Send className="mr-2 h-4 w-4" />
                {data.running ? 'Sending…' : data.remaining === 0 ? 'Everyone has it' : `Send to ${data.remaining}`}
              </Button>
            </div>
          </>
        )}

        {showPreview &&
          (preview.isLoading ? (
            <Spinner />
          ) : preview.data ? (
            <div className="space-y-2">
              <p className="text-sm">
                <span className="text-muted-foreground">Subject:</span> {preview.data.subject}
              </p>
              {/* sandbox: the preview runs no script and cannot navigate the dashboard. */}
              <iframe
                title="Policy notice preview"
                sandbox=""
                srcDoc={preview.data.html}
                className="h-[420px] w-full rounded-md border bg-white"
              />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">The preview could not be loaded.</p>
          ))}
      </CardContent>
    </Card>
  );
}
