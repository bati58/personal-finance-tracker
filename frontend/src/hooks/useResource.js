import { useEffect, useState } from 'react';
import { errorMessage, request } from '../api';

export default function useResource(path, revision) {
  const [retry, setRetry] = useState(0);
  const [response, setResponse] = useState(null);
  const key = JSON.stringify([path, revision, retry]);

  useEffect(() => {
    const controller = new AbortController();
    request(path, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setResponse({ ...result, key });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResponse({ error: errorMessage(error), key });
      });
    return () => controller.abort();
  }, [path, key]);

  return {
    ...(response?.key === key ? response : { loading: true }),
    retry: () => setRetry((value) => value + 1)
  };
}
