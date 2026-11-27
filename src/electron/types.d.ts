declare module 'qqmusic-api-enhanced' {
  const api: Record<string, (query?: Record<string, unknown>) => Promise<{
    status: number;
    body: Record<string, unknown>;
    cookie?: string[];
  }>>;
  export default api;
}

declare module '@neteasecloudmusicapienhanced/api' {
  const api: Record<string, (query?: Record<string, unknown>) => Promise<{
    status: number;
    body: Record<string, unknown>;
    cookie?: string[];
  }>>;
  export = api;
}
