/** What a public function that can fail returns: its data, or a message for the user. */
export type Result<T> = { success: true; data: T } | { success: false; error: string };
