"use client";

import Link from "next/link";
import AwsShell from "./AwsShell";

interface ComingSoonPageProps {
  title: string;
  sectionDescription: string;
  breadcrumbLabel: string;
}

export default function ComingSoonPage({
  title,
  sectionDescription,
  breadcrumbLabel,
}: ComingSoonPageProps) {
  return (
    <AwsShell
      breadcrumbs={[
        { label: "Route 53", href: "/hosted-zones" },
        { label: breadcrumbLabel },
      ]}
    >
      <div className="max-w-4xl">
        <h1 className="text-[22px] font-bold text-[var(--aws-text)] mb-1">
          {title}
        </h1>
        <p className="text-[13px] text-[var(--aws-text-secondary)] mb-5">
          {sectionDescription}
        </p>

        <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-sm p-8 text-center">
          <div className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#0972d3]/10 text-[var(--aws-blue)] border border-[#0972d3]/25 mb-3">
            Coming Soon
          </div>
          <h2 className="text-[18px] font-bold text-[var(--aws-text)] mb-2">
            {title} is mocked in this Route 53 workspace
          </h2>
          <p className="text-[13px] text-[var(--aws-text-secondary)] max-w-lg mx-auto mb-5">
            This section is a placeholder matching the AWS Route 53 Console navigation.
            Full DNS workflow management is available under Hosted zones.
          </p>
          <Link
            href="/hosted-zones"
            className="inline-flex items-center px-4 py-1.5 rounded text-[13px] font-bold bg-[#ec7211] hover:bg-[#dd6b10] text-white"
          >
            Go to Hosted zones
          </Link>
        </div>
      </div>
    </AwsShell>
  );
}
