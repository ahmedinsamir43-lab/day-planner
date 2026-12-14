import Link from 'next/link'

export default function Page() {
  return (
    <main className="grid min-h-full place-items-center p-8 text-center">
      <div>
        <h1 className="text-3xl font-semibold">dayplanner</h1>
        <Link href="/app/" className="mt-4 inline-block underline">
          App
        </Link>
      </div>
    </main>
  )
}
