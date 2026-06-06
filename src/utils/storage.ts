export async function readData<T>(filename: string, defaultValue: T): Promise<T> {
  try {
    if (window.dataAPI && window.dataAPI.read) {
      const data = await window.dataAPI.read(filename)
      if (data === null || data === undefined) {
        return defaultValue
      }
      return data as T
    }
    const stored = localStorage.getItem(`traffic_${filename}`)
    if (stored) {
      return JSON.parse(stored) as T
    }
    return defaultValue
  } catch (e) {
    console.error(`Failed to read ${filename}:`, e)
    return defaultValue
  }
}

export async function writeData<T>(filename: string, data: T): Promise<boolean> {
  try {
    if (window.dataAPI && window.dataAPI.write) {
      return await window.dataAPI.write(filename, data)
    }
    localStorage.setItem(`traffic_${filename}`, JSON.stringify(data))
    return true
  } catch (e) {
    console.error(`Failed to write ${filename}:`, e)
    return false
  }
}
