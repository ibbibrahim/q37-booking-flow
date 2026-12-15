import apiClient from '@/utils/apiClient';

export const pushApi = {
  getVapidPublicKey: async (): Promise<string | null> => {
    try {
      const response = await apiClient.get<{ publicKey?: string }>('/api/push/vapid-public-key');
      return response.data?.publicKey || null;
    } catch {
      return null;
    }
  },

  subscribePush: async (subscription: PushSubscriptionJSON): Promise<void> => {
    await apiClient.post('/api/push/subscribe', {
      endpoint: subscription.endpoint,
      keys: subscription.keys,
    });
  },

  // authToken lets logout send the request after localStorage has been cleared.
  unsubscribePush: async (endpoint: string, authToken?: string | null): Promise<void> => {
    await apiClient.post(
      '/api/push/unsubscribe',
      { endpoint },
      authToken ? { headers: { Authorization: `Bearer ${authToken}` } } : undefined
    );
  },
};

export const getVapidPublicKey = pushApi.getVapidPublicKey;
export const subscribePush = pushApi.subscribePush;
export const unsubscribePush = pushApi.unsubscribePush;
