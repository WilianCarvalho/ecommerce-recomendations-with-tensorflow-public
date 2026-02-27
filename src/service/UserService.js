export class UserService {
    #storageKey = 'ew-academy-users';
    #apiBaseUrl;

    constructor(apiBaseUrl = 'http://localhost:4000') {
        this.#apiBaseUrl = apiBaseUrl;
    }

    async getDefaultUsers() {
        try {
            let users = await this.#fetchUsersFromApi();

            if (!users.length) {
                const syncResponse = await fetch(`${this.#apiBaseUrl}/api/users/sync`, {
                    method: 'POST',
                });
                if (!syncResponse.ok) throw new Error('Falha ao sincronizar usuarios padrao');

                users = await this.#fetchUsersFromApi();
            }

            this.#setStorage(users);
            return users;
        } catch (_error) {
            const response = await fetch('./data/users.json');
            const users = await response.json();
            this.#setStorage(users);
            return users;
        }
    }

    async getUsers() {
        try {
            const users = await this.#fetchUsersFromApi();
            this.#setStorage(users);
            return users;
        } catch (_error) {
            return this.#getStorage();
        }
    }

    async getUserById(userId) {
        try {
            const response = await fetch(`${this.#apiBaseUrl}/api/users/${userId}`);
            if (!response.ok) throw new Error('Falha ao carregar usuario');

            const data = await response.json();
            const user = data.user;
            this.#upsertUserInStorage(user);
            return user;
        } catch (_error) {
            const users = this.#getStorage();
            return users.find((user) => user.id === userId);
        }
    }

    async updateUser(user) {
        const users = this.#getStorage();
        const userIndex = users.findIndex((u) => u.id === user.id);

        users[userIndex] = { ...users[userIndex], ...user };
        this.#setStorage(users);

        return users[userIndex];
    }

    async addUser(user) {
        try {
            const response = await fetch(`${this.#apiBaseUrl}/api/users`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    name: user.name,
                    age: user.age,
                }),
            });

            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.error ?? 'Falha ao criar usuario');
            }

            const data = await response.json();
            this.#upsertUserInStorage(data.user);
            return data.user;
        } catch (_error) {
            const users = this.#getStorage();
            const nextId = users.length ? Math.max(...users.map((u) => u.id)) + 1 : 1;
            const newUser = {
                id: nextId,
                name: user.name,
                age: user.age,
                purchases: [],
            };
            this.#setStorage([newUser, ...users]);
            return newUser;
        }
    }

    async addPurchase(userId, productId) {
        try {
            const response = await fetch(`${this.#apiBaseUrl}/api/users/${userId}/purchases`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ productId }),
            });

            if (!response.ok) throw new Error('Falha ao salvar compra');

            const data = await response.json();
            this.#upsertUserInStorage(data.user);
            return data.user;
        } catch (_error) {
            const users = this.#getStorage();
            const user = users.find((item) => item.id === userId);
            if (!user) return null;
            return user;
        }
    }

    async removePurchase(userId, productId) {
        try {
            const response = await fetch(`${this.#apiBaseUrl}/api/users/${userId}/purchases/${productId}`, {
                method: 'DELETE',
            });

            if (!response.ok) throw new Error('Falha ao remover compra');

            const data = await response.json();
            this.#upsertUserInStorage(data.user);
            return data.user;
        } catch (_error) {
            const users = this.#getStorage();
            const user = users.find((item) => item.id === userId);

            if (!user) return null;

            const index = user.purchases.findIndex((purchase) => purchase.id === productId);
            if (index !== -1) user.purchases.splice(index, 1);

            this.#upsertUserInStorage(user);
            return user;
        }
    }

    async #fetchUsersFromApi() {
        const response = await fetch(`${this.#apiBaseUrl}/api/users`);
        if (!response.ok) throw new Error('Falha ao carregar usuarios');

        const data = await response.json();
        return data.users ?? [];
    }

    #upsertUserInStorage(user) {
        const users = this.#getStorage();
        const index = users.findIndex((item) => item.id === user.id);

        if (index === -1) {
            this.#setStorage([user, ...users]);
            return;
        }

        users[index] = user;
        this.#setStorage(users);
    }

    #getStorage() {
        const data = sessionStorage.getItem(this.#storageKey);
        return data ? JSON.parse(data) : [];
    }

    #setStorage(data) {
        sessionStorage.setItem(this.#storageKey, JSON.stringify(data));
    }
}
