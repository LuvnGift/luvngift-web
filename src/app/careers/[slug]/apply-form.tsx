'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2 } from 'lucide-react';
import { useApplyToJob } from '@/hooks/use-careers';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FloatingInput, FloatingTextarea } from '@/components/ui/floating-field';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { jobApplicationSchema, RESUME_MAX_BYTES, RESUME_MIME_TYPES } from '@luvngift/shared';

const MAX_RESUME_BYTES = RESUME_MAX_BYTES;
const ACCEPTED: readonly string[] = RESUME_MIME_TYPES;

// The text fields are the API's own (jobApplicationSchema in @luvngift/shared);
// the CV is a browser file, checked here before upload.
const schema = jobApplicationSchema.extend({
  resume: z
    .custom<FileList>((v) => typeof FileList !== 'undefined' && v instanceof FileList && v.length > 0, 'Please attach your résumé')
    .refine((files) => files?.[0] && files[0].size <= MAX_RESUME_BYTES, 'Résumé must be 5MB or smaller')
    .refine((files) => files?.[0] && ACCEPTED.includes(files[0].type), 'Résumé must be a PDF or Word document'),
});

type FormValues = z.infer<typeof schema>;

export function ApplyForm({ jobId }: { jobId: string }) {
  const [submitted, setSubmitted] = useState(false);
  const { mutateAsync, isPending } = useApplyToJob(jobId);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { website: '' } });

  const onSubmit = async (values: FormValues) => {
    if (values.website) return; // honeypot tripped
    const fd = new FormData();
    fd.append('firstName', values.firstName);
    fd.append('lastName', values.lastName);
    fd.append('email', values.email);
    if (values.phone) fd.append('phone', values.phone);
    if (values.coverLetter) fd.append('coverLetter', values.coverLetter);
    fd.append('resume', values.resume[0]);
    try {
      await mutateAsync(fd);
      setSubmitted(true);
    } catch {
      // error toast handled in the hook
    }
  };

  if (submitted) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
            <CheckCircle2 className="h-7 w-7 text-primary" />
          </div>
          <h2 className="text-xl font-bold">Application received!</h2>
          <p className="max-w-md text-muted-foreground">
            Thanks for applying. We&apos;ve emailed you a confirmation and our team will be in touch if
            there&apos;s a good fit.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="py-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <FloatingInput
              id="firstName"
              label="First name"
              autoComplete="given-name"
              error={errors.firstName?.message}
              {...register('firstName')}
            />
            <FloatingInput
              id="lastName"
              label="Last name"
              autoComplete="family-name"
              error={errors.lastName?.message}
              {...register('lastName')}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FloatingInput
              id="email"
              label="Email"
              type="email"
              autoComplete="email"
              error={errors.email?.message}
              {...register('email')}
            />
            <FloatingInput
              id="phone"
              label="Phone (optional)"
              type="tel"
              autoComplete="tel"
              error={errors.phone?.message}
              {...register('phone')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="resume">Résumé (PDF or Word, max 5MB)</Label>
            <Input id="resume" type="file" accept=".pdf,.doc,.docx" {...register('resume')} />
            {errors.resume && <p className="text-xs text-destructive">{errors.resume.message as string}</p>}
          </div>

          <FloatingTextarea
            id="coverLetter"
            label="Cover letter (optional)"
            rows={5}
            note="Tell us why you'd be a great fit."
            error={errors.coverLetter?.message}
            {...register('coverLetter')}
          />

          {/* Honeypot */}
          <div aria-hidden="true" className="hidden">
            <input tabIndex={-1} autoComplete="off" {...register('website')} />
          </div>

          <Button type="submit" className="w-full" size="lg" disabled={isPending}>
            {isPending ? <><Spinner size="sm" className="mr-2" />Submitting...</> : 'Submit application'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
