const files = new Map<string, Promise<unknown>>()

/** public/data 의 JSON. 한 번 받은 파일은 화면을 오가도 다시 받지 않는다 */
export function load<T>(name: string): Promise<T> {
  const old = files.get(name)
  if (old) return old as Promise<T>
  const file = fetch(`${import.meta.env.BASE_URL}data/${name}.json`, { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error(`${name} ${r.status}`)
    return r.json()
  })
  files.set(name, file)
  file.catch(() => files.delete(name))
  return file
}
