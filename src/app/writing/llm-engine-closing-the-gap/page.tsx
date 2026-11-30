import type { Metadata } from "next";
import Link from "next/link";
import SilkBackground from "@/components/SilkBackground";

const POST_TITLE = "How my from-scratch LLM engine caught up with llama.cpp on the CPU";
const POST_DESCRIPTION =
  "Running on the quantized weights directly took my C++ inference engine from 12.6 to 74.6 tokens per second on an Apple M4, level with llama.cpp's CPU backend.";

export const metadata: Metadata = {
  title: POST_TITLE,
  description: POST_DESCRIPTION,
  openGraph: {
    type: "article",
    url: "/writing/llm-engine-closing-the-gap",
    title: POST_TITLE,
    description: POST_DESCRIPTION,
    // A page-level openGraph replaces the inherited one, so re-add the site share image.
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Fatin Mojumder" }],
  },
};

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-14 mb-4 text-[22px] font-semibold tracking-[-0.02em] text-foreground">{children}</h2>;
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="mb-5 leading-[1.75] text-foreground/80">{children}</p>;
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded-md border border-border bg-white/[.04] px-1.5 py-0.5 font-mono text-[0.85em] text-accent">
      {children}
    </code>
  );
}

function A({ href, children }: { href: string; children: React.ReactNode }) {
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      className="text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

function Table({ head, rows, bold }: { head: string[]; rows: string[][]; bold?: number[] }) {
  return (
    <div className="my-6 overflow-x-auto rounded-2xl border border-border">
      <table className="w-full text-sm text-left">
        <thead className="bg-white/[.03] text-foreground">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={i}
              className={`border-t border-border ${bold?.includes(i) ? "font-medium text-accent" : "text-foreground/80"}`}
            >
              {r.map((c, j) => (
                <td key={j} className="whitespace-nowrap px-4 py-3">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const REPO = "https://github.com/fatinm1/LLM-Engine";

export default function LlmEngineClosingTheGapPost() {
  return (
    <>
      <SilkBackground />
      <article className="relative mx-auto w-full max-w-[768px] px-6 pt-20">
        <Link href="/writing" className="font-mono text-xs text-muted hover:text-foreground">
          &larr; Writing
        </Link>

        <h1 className="mb-4 mt-6 text-[clamp(30px,4.5vw,42px)] font-semibold leading-[1.15] tracking-[-0.035em] text-foreground">
          How my from-scratch LLM engine caught up with llama.cpp on the CPU
        </h1>
        <p className="mb-10 font-mono text-xs text-faint">November 2026 · Fatin Mojumder</p>

        <div className="mb-10 rounded-2xl border border-[#2f3a10] bg-accent/[.04] p-6">
          <p className="mb-3 font-medium text-accent">The short version</p>
          <ul className="list-disc space-y-2 pl-5 text-foreground/80 marker:text-faint">
            <li>
              In October my engine generated 12.6 tokens per second and llama.cpp was almost 9x faster. I
              wrote up <A href="/writing/llm-engine-benchmark">why</A>: my engine expanded the model to a
              format six times larger, so every token dragged far more data through memory.
            </li>
            <li>
              I fixed that. It now runs on the compressed weights directly, and on the same MacBook it
              generates <strong className="text-foreground">74.6 tokens per second</strong> on 4 threads,
              against 71.9 for llama.cpp&apos;s CPU backend. Memory dropped from 5,756 MB to 1,079 MB.
            </li>
            <li>
              It is not faster than llama.cpp overall. Reading the prompt is still about 2x slower, and
              llama.cpp on the GPU generates 111 tokens per second.
            </li>
          </ul>
        </div>

        <H2>Where I left off</H2>
        <P>
          <A href={REPO}>LLM Engine</A> (the project I now show as TokenForge) is a C++ program I wrote
          to run Meta&apos;s Llama 3.2 on a laptop CPU: it reads the model file, splits text into tokens,
          runs the transformer and picks the next word, with no machine learning libraries.
        </P>
        <P>
          The <A href="/writing/llm-engine-benchmark">October benchmark</A> showed that almost all of the
          time per token went into matrix vector products, and that those were slow because of how many
          bytes they read. The model file stores each weight in about 5 bits. My engine converted every
          weight to a 32 bit float at load, so each token read 4.9 GB of weights instead of 0.8 GB. The
          writeup ended with a list of six changes. This post covers the five I made and what they did.
        </P>

        <H2>What I changed</H2>
        <P>
          <strong className="text-foreground">1. Stop expanding the weights.</strong> The engine now
          memory maps the model file and points straight at the packed weight blocks inside it. Before
          each matrix vector product, the input vector is quantized once to 8 bit blocks, and every
          output row becomes an integer dot product on the packed Q4_K, Q6_K or Q8_0 blocks, with the
          block scales applied once per sub-block. That is the approach llama.cpp uses, and the block
          layouts are llama.cpp&apos;s so the file decodes identically; the code is my own. Weight data
          read per token went from <strong className="text-foreground">4.94 GB to 763 MB</strong>, about
          6.5x less.
        </P>
        <P>
          <strong className="text-foreground">2. Write the inner loop for the hardware.</strong> The dot
          products have NEON versions for Apple Silicon (using the <Code>sdot</Code> instruction, with a
          fallback for chips without it), an AVX2 version for x86, and a plain scalar version that the
          others are tested against.
        </P>
        <P>
          <strong className="text-foreground">3. Split the rows across a worker pool.</strong> In October
          the thread pool only split up attention heads, which are tiny. Now a persistent fork-join pool
          splits the rows of every matrix vector product, handing out chunks dynamically so the M4&apos;s
          performance and efficiency cores both stay busy.
        </P>
        <P>
          <strong className="text-foreground">4. Stop copying what can be shared.</strong> The output layer
          now points at the embedding matrix instead of copying it, which saved about 1 GB. The Q, K and V
          projections share one quantized copy of their input, and so do the gate and up projections.
        </P>
        <P>
          <strong className="text-foreground">5. Precompute RoPE.</strong> The rotary position
          frequencies are now computed once instead of for every token. While doing this I found the
          engine was ignoring the <Code>rope_freqs</Code> scaling factors that Llama 3 model files carry,
          so that was a correctness fix as well as a speedup.
        </P>
        <P>
          The sixth item, processing the whole prompt as one batch, is still open.
        </P>

        <H2>Results</H2>
        <P>
          Same machine and model as before: MacBook Air, Apple M4 (10 cores, 24 GB), Llama 3.2 1B Instruct
          Q4_K_M, a 42 token prompt, 128 generated tokens, greedy decoding, median of 3 runs. llama.cpp is
          the Homebrew build of <Code>llama-bench</Code> on the same file.
        </P>
        <Table
          head={["engine", "generation tok/s", "prompt tok/s", "peak memory"]}
          bold={[1, 2]}
          rows={[
            ["LLM Engine, October (32 bit weights)", "12.6", "8.7", "5,756 MB"],
            ["LLM Engine, 1 thread", "30.5", "31.0", "1,079 MB"],
            ["LLM Engine, 4 threads", "74.6", "76.4", "1,078 MB"],
            ["LLM Engine, 10 threads", "72.1", "75.2", "1,083 MB"],
            ["llama.cpp, CPU, 1 thread", "27.0", "50.0", ""],
            ["llama.cpp, CPU, 4 threads", "71.9", "163.6", ""],
            ["llama.cpp, GPU (Metal)", "111.0", "863.7", ""],
          ]}
        />
        <P>
          Generation is <strong className="text-foreground">5.9x faster</strong> than in October and level
          with llama.cpp&apos;s CPU backend at the same thread count: 30.5 against 27.0 on one thread,
          74.6 against 71.9 on four. Memory is 5.3x lower and now sits close to the file size plus the
          KV cache, because the weights are read straight from the mapped file. Loading takes 0.09
          seconds instead of 4.4.
        </P>

        <H2>What the numbers say</H2>
        <P>
          <strong className="text-foreground">One thread is no longer limited by memory.</strong> In
          October a single thread pulled about 62 GB/s of weights, roughly half the M4&apos;s
          bandwidth, and still only managed 12.6 tokens per second because each token needed 4.9 GB.
          Now a single thread moves about 23 GB/s. Each byte needs more work (unpacking blocks and
          applying scales), so one core runs out of arithmetic before memory runs out of bytes. That is
          why threads help now, when they couldn&apos;t have helped much before.
        </P>
        <P>
          <strong className="text-foreground">Four threads is the sweet spot, and I don&apos;t fully know
          why.</strong> Four threads move about 55 GB/s and ten threads are slightly slower. That is
          less than the single thread pulled in October, so it isn&apos;t simply the memory limit. My
          guess is the cost of synchronizing the pool, which hands out and collects work for each of the
          roughly 113 matrix vector products per token (seven in each of 16 layers, plus the output
          layer), together with the slower efficiency cores. I haven&apos;t measured that yet.
        </P>
        <P>
          <strong className="text-foreground">The prompt oddity went away.</strong> In October the prompt
          ran slower than generation even though, one token at a time, they do the same work. Now they
          run at the same speed (31.0 and 30.5 on one thread), which is what you would expect. Batching
          the prompt is the next fix; llama.cpp turns it into matrix-matrix products, which is why it
          reads prompts about 2x faster on the CPU.
        </P>

        <H2>Checking it still gives the right answers</H2>
        <P>
          Faster is only useful if the output is the same. I kept the old 32 bit path behind a flag,{" "}
          <Code>LLM_REFERENCE_FP32=1</Code>, and wrote <Code>llm_compare</Code> to run both side by side on
          the real model. Over 64 greedy steps, the quantized kernels picked the same next token as the
          32 bit reference 63 times, and the logits stayed very close (cosine similarity at least
          0.997). The one disagreement came at a step where the top two tokens were nearly tied, which
          rounding the activations to 8 bits can flip.
        </P>
        <P>
          The kernels also have unit tests against plain floating point math, and the NEON versions are
          tested with and without the <Code>sdot</Code> instruction. One limit: all of this compares my
          engine with itself, not with llama.cpp&apos;s output.
        </P>

        <H2>What&apos;s still missing</H2>
        <ul className="mb-5 list-disc space-y-2 pl-6 leading-[1.75] text-foreground/80 marker:text-faint">
          <li>
            <strong className="text-foreground">Prompt batching.</strong> Prompts are still processed one
            token at a time.
          </li>
          <li>
            <strong className="text-foreground">Tokenizer parity.</strong> On 8 test strings, my tokenizer
            matches llama.cpp on 3. Plain sentences and numbers match; contractions, extra spaces, tabs
            and newlines, camelCase and non-ASCII text don&apos;t, because I haven&apos;t implemented the
            Llama 3 pre-tokenizer rules yet. Prompts like that reach the model as different tokens.
          </li>
          <li>
            <strong className="text-foreground">The GPU.</strong> The engine is CPU only. llama.cpp on the
            M4&apos;s GPU still generates about 1.5x faster than my best CPU number.
          </li>
        </ul>

        <H2>What I learned</H2>
        <P>
          The October measurements told me exactly where to dig, and the fix they pointed at, reading
          fewer bytes per token, delivered most of the gain. The other lesson is that fixing one
          bottleneck exposes the next. Once the bytes dropped 6.5x, a single core became limited by
          arithmetic and four cores by something I still have to measure. I wouldn&apos;t have seen
          either without running the benchmark again after the change.
        </P>

        <p className="mt-12 border-t border-border pt-6 text-sm text-muted">
          The code and benchmark tools are in the <A href={REPO}>repo</A>. Raw results for this post are in{" "}
          <Code>bench/results/20261115-012213</Code> (speed and memory) and{" "}
          <Code>bench/results/verify-20261115-012039</Code> (correctness and tokenizer checks).
        </p>
      </article>
    </>
  );
}
