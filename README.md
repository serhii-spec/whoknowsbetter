# Хто мене знає

Різдвяна гра для чотирьох в одній кімнаті: https://serhii-spec.github.io/whoknowsbetter/

- `index.html`: інтерфейс. `engine.js`: питання й детермінована логіка. `net.js`: Firebase і MockDB. `config.js`: ключі.
- Без Firebase: відкрий із `?mock`, кожна вкладка є окремим гравцем.
- При кожному викладенні збільшуй `VER` і всі `?v=` в `index.html`.
- `firestore.rules`: спільні правила для всіх ігор. Вставляти в консолі Firebase лише повністю.
