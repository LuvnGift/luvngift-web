'use client';

import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, User, FileText, ShieldAlert } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { FloatingInput, FloatingSelect, FloatingTextarea } from '@/components/ui/floating-field';
import { Spinner } from '@/components/ui/spinner';
import { useCreateVendor, useUpdateVendor, VendorInput } from '@/hooks/use-admin';
import type { Vendor } from '@luvngift/shared';
import { CONTACT_CHANGE_HOLD_HOURS, NIGERIAN_STATES, partnerContactChanges, totpCodeSchema } from '@luvngift/shared';

const NAME_RE = /^[a-zA-ZÀ-ÖØ-öø-ÿ'\-\s]+$/;

const schema = z.object({
  name: z.string().trim().min(2, 'Business name is required').max(100),
  firstName: z.string().trim().min(1, 'First name is required').max(50).regex(NAME_RE, 'Letters only'),
  lastName: z.string().trim().min(1, 'Last name is required').max(50).regex(NAME_RE, 'Letters only'),
  email: z.string().trim().email('Invalid email address'),
  phone: z.string().regex(/^\d{11}$/, 'Enter a valid 11-digit number'),
  address: z.string().trim().min(5, 'Address is required').max(200),
  state: z.string().min(2, 'Please select a state'),
  notes: z.string().trim().max(500).optional(),
});

type FormValues = z.infer<typeof schema>;

function formatPhone(digits: string): string {
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

function SectionHeading({ icon: Icon, children }: { icon: typeof User; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10">
        <Icon className="h-3.5 w-3.5 text-primary" />
      </span>
      <h3 className="text-sm font-semibold">{children}</h3>
    </div>
  );
}

interface Props {
  open: boolean;
  onClose: () => void;
  vendor?: (Vendor & { contactName?: string | null; status?: string }) | null;
}

export default function VendorFormModal({ open, onClose, vendor }: Props) {
  const isEdit = !!vendor;
  const create = useCreateVendor();
  const update = useUpdateVendor();
  const isPending = create.isPending || update.isPending;

  const [totpCode, setTotpCode] = useState('');
  const { register, handleSubmit, control, reset, watch, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      address: '',
      state: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (vendor) {
      const [first = '', ...rest] = (vendor.contactName ?? '').split(' ');
      reset({
        name: vendor.name,
        firstName: first,
        lastName: rest.join(' '),
        email: vendor.email,
        phone: (vendor.phone ?? '').replace(/\D/g, '').slice(0, 11),
        address: vendor.address,
        state: vendor.state,
        notes: vendor.notes ?? '',
      });
    } else {
      reset({
        name: '',
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        address: '',
        state: '',
        notes: '',
      });
    }
    setTotpCode('');
  }, [vendor, open, reset]);

  // Bank-details links go to the partner's email and phone, so changing either
  // needs a fresh 2FA code (the API enforces it with the same shared rule).
  const contactChanged =
    isEdit && !!vendor && partnerContactChanges(vendor, { email: watch('email'), phone: watch('phone') }).length > 0;
  const codeOk = !contactChanged || totpCodeSchema.safeParse(totpCode).success;

  const onSubmit = async (values: FormValues) => {
    const data: VendorInput = {
      name: values.name,
      contactName: `${values.firstName.trim()} ${values.lastName.trim()}`.trim(),
      email: values.email,
      phone: values.phone,
      address: values.address,
      state: values.state,
      notes: values.notes || undefined,
    };
    try {
      if (isEdit && vendor) {
        await update.mutateAsync({ id: vendor.id, ...data, ...(contactChanged ? { totpCode } : {}) });
      } else {
        await create.mutateAsync(data);
      }
      onClose();
    } catch {
      // errors handled in mutation hooks via toast
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit vendor' : 'Add vendor'}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {isEdit
              ? 'Update vendor details below.'
              : 'Partners added here start pending, like applicants: approve them on their page once the address, interview and sample hamper checks pass.'}
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 pt-2" noValidate>
          {/* Business */}
          <div className="space-y-4">
            <SectionHeading icon={Building2}>Business details</SectionHeading>

            <FloatingInput id="vf-name" label="Business name" error={errors.name?.message} {...register('name')} />

            <div className="grid grid-cols-2 gap-4">
              <FloatingSelect id="vf-state" label="State" error={errors.state?.message} {...register('state')}>
                <option value="">Select state</option>
                {NIGERIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </FloatingSelect>
            </div>

            <FloatingInput
              id="vf-address"
              label="Business address"
              error={errors.address?.message}
              {...register('address')}
            />
          </div>

          {/* Contact */}
          <div className="space-y-4 border-t pt-4">
            <SectionHeading icon={User}>Contact person</SectionHeading>

            <div className="grid grid-cols-2 gap-4">
              <FloatingInput id="vf-firstName" label="First name" error={errors.firstName?.message} {...register('firstName')} />
              <FloatingInput id="vf-lastName" label="Last name" error={errors.lastName?.message} {...register('lastName')} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FloatingInput id="vf-email" label="Email" type="email" error={errors.email?.message} {...register('email')} />
              <Controller
                control={control}
                name="phone"
                render={({ field }) => (
                  <FloatingInput
                    id="vf-phone"
                    label="Phone"
                    hint="Their Nigerian number, e.g. 080-1234-5678."
                    inputMode="numeric"
                    value={formatPhone(field.value ?? '')}
                    onBlur={field.onBlur}
                    onChange={(e) => field.onChange(e.target.value.replace(/\D/g, '').slice(0, 11))}
                    error={errors.phone?.message}
                  />
                )}
              />
            </div>
          </div>

          {contactChanged && (
            <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50/50 p-3 text-sm">
              <p className="flex gap-2 text-xs text-amber-800">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                You are changing where this partner&rsquo;s bank-details links and payout notices go. Only do this on a request
                you have confirmed on the contacts already on file. Their old email and phone will be told, and no bank-details
                link can be sent for {CONTACT_CHANGE_HOLD_HOURS} hours.
              </p>
              <FloatingInput
                id="vf-totp"
                label="2FA code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
              />
            </div>
          )}

          {/* Notes */}
          <div className="space-y-4 border-t pt-4">
            <SectionHeading icon={FileText}>Additional info</SectionHeading>
            <FloatingTextarea
              id="vf-notes"
              label="Notes (optional)"
              rows={3}
              note="Capacity, service area, specialisations."
              error={errors.notes?.message}
              {...register('notes')}
            />
          </div>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending || !codeOk}>
              {isPending
                ? <><Spinner size="sm" className="mr-2" />Saving...</>
                : isEdit ? 'Save changes' : 'Add vendor'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
