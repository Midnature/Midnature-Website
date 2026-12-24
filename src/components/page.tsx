import type { ReactNode } from "react";

export const Page = ({ children, narrow }: { children: ReactNode; narrow?: boolean }) => <div className={`wrap py-8 sm:py-12 lg:py-16 ${narrow ? "max-w-3xl!" : ""}`}>{children}</div>;

export const Title = ({ children, text }: { children: ReactNode; text?: ReactNode }) => (
  <div className="mb-7 sm:mb-10"><h1 className="h-section">{children}</h1>{text && <p className="mt-3 max-w-2xl text-base text-muted sm:text-lg">{text}</p>}</div>
);

export const Head = ({ kicker, title, text, mid }: { kicker: string; title: string; text?: ReactNode; mid?: boolean }) => (
  <div className={mid ? "mx-auto max-w-3xl text-center" : "max-w-2xl"}><p className={mid ? "kicker-mid" : "kicker"}>{kicker}</p><h2 className="h-section mt-2 sm:mt-3">{title}</h2>{text && <div className="mt-2 text-base leading-relaxed text-muted sm:mt-3 sm:text-lg">{text}</div>}</div>
);
