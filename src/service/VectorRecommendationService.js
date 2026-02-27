export class VectorRecommendationService {
    #apiBaseUrl;

    constructor(apiBaseUrl = 'http://localhost:4000') {
        this.#apiBaseUrl = apiBaseUrl;
    }

    async getRecommendations(user, topK = 8) {
        const response = await fetch(`${this.#apiBaseUrl}/api/recommendations`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                user,
                topK,
            }),
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.error ?? 'Falha ao buscar recomendacoes vetoriais.');
        }

        const data = await response.json();
        return data.recommendations ?? [];
    }
}
