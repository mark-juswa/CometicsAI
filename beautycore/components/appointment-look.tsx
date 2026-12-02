'use client';
import Image from 'next/image';
import { LookInformation } from './look-information';
import { featureFromType, type LookDetails } from '../lib/business/look-information';
import { useRef } from 'react';
export type AppointmentLook = {
  id: string;
  styleName: string;
  styleType: string;
  styleId?: string;
  lookDetails?: LookDetails | null;
  imageUrl: string;
};
export function AppointmentLookPreview({ look, prominent = false }: { look: AppointmentLook | null | undefined; prominent?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  if (!look) return null;
  return (
    <div className="booking-look-reference">
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="flex flex-wrap items-center gap-3 text-left text-[#4B1D52]"
      >
        <Image
          src={look.imageUrl}
          alt={`Requested ${look.styleName}`}
          width={prominent ? 160 : 80}
          height={prominent ? 160 : 80}
          unoptimized
          className={`${prominent ? 'h-40 w-40' : 'h-20 w-20'} rounded-lg border border-[#B89B5E]/50 bg-[#FAF8F5] object-contain`}
        />
        <span>
          <strong className="block">{look.styleName}</strong>
          <span className="text-sm text-[#3B2342]">{prominent ? 'View full generated photo' : 'View requested look'}</span>
        </span>
      </button>
      <LookInformation
        saved
        feature={featureFromType(look.styleType)}
        styleId={look.styleId ?? ''}
        details={look.lookDetails}
      />
      <dialog
        aria-label={`Requested ${look.styleName}`}
        ref={ref}
        className="studio-result-dialog"
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div className="studio-result-content">
          <div className="studio-result-header">
            <h2>{look.styleName}</h2>
            <button
              type="button"
              className="studio-secondary-button"
              onClick={() => ref.current?.close()}
            >
              ← Back
            </button>
          </div>
          <div className="relative h-[65vh]">
            <Image
              src={look.imageUrl}
              alt={`Client-selected ${look.styleName}`}
              fill
              unoptimized
              className="object-contain"
            />
          </div>
          <LookInformation
            saved
            feature={featureFromType(look.styleType)}
            styleId={look.styleId ?? ''}
            details={look.lookDetails}
          />
          <p className="studio-result-note">
            Client-selected reference for this appointment. Confirm the final service with the
            client.
          </p>
        </div>
      </dialog>
    </div>
  );
}
