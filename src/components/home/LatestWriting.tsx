import Link from "next/link";
import { Reveal } from "./Reveal";

export default function LatestWriting() {
  return (
    <Reveal id="writing" ariaLabel="Latest writing">
      <Link href="/writing/llm-engine-closing-the-gap" className="silk-glowborder block">
        <div className="flex flex-col gap-2 rounded-[17px] bg-[#0a0a0d] p-6">
          <span className="font-mono text-xs text-accent">Latest writing</span>
          <span className="text-[19px] font-semibold leading-[1.35] text-foreground">
            How my LLM engine caught up with llama.cpp on the CPU{" "}
            <span className="silk-arrow text-[#8b8b93]">↗</span>
          </span>
          <span className="text-sm text-[#8b8b93]">
            From 12.6 to 74.6 tokens per second on an Apple M4: what changed and what&apos;s still missing.
          </span>
        </div>
      </Link>
    </Reveal>
  );
}
