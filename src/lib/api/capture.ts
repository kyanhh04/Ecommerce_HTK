export async function capture<T>(
  operation: Promise<T>,
): Promise<{ data: T; error: null } | { data: null; error: string }> {
  try {
    return { data: await operation, error: null };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : "Vui lòng thử lại.",
    };
  }
}
