const input = document.getElementById('exportedFile');
const processButton = document.getElementById('processButton');
const resultsDiv = document.getElementById('results');

// Matches followers_1.json, followers_2.json, ... in any folder of the zip.
const FOLLOWERS_PATTERN = /(^|\/)followers_and_following\/followers_\d+\.json$/;
const FOLLOWING_PATTERN = /(^|\/)followers_and_following\/following\.json$/;

processButton.addEventListener('click', async () => {
    const file = input.files[0];
    if (!file) {
        showMessage('Por favor, selecciona un archivo zip.', true);
        return;
    }

    processButton.disabled = true;
    showMessage('Procesando...');

    try {
        const zip = await JSZip.loadAsync(file);
        const { followers, following, warning } = await readConnections(zip);
        displayResults(followers, following, warning);
    } catch (error) {
        console.error(error);
        showMessage(error.message || 'No se pudo leer el archivo zip.', true);
    } finally {
        processButton.disabled = false;
    }
});

async function readConnections(zip) {
    const paths = Object.keys(zip.files);
    const followerPaths = paths.filter(path => FOLLOWERS_PATTERN.test(path));
    const followingPath = paths.find(path => FOLLOWING_PATTERN.test(path));

    if (followerPaths.length === 0 || !followingPath) {
        const isHtmlExport = paths.some(path => /followers_and_following\/.*\.html$/.test(path));
        throw new Error(isHtmlExport
            ? 'El archivo fue exportado en formato HTML. Vuelve a exportar tus datos de Instagram eligiendo el formato JSON.'
            : 'No se encontraron los archivos de seguidores/seguidos en el zip. Asegúrate de subir la exportación de Instagram en formato JSON.');
    }

    const followers = new Set();
    const followerEntriesAll = [];
    for (const path of followerPaths) {
        const data = await readJson(zip, path);
        const entries = Array.isArray(data) ? data : (data.relationships_followers || []);
        entries.forEach(entry => addUsername(followers, entry));
        followerEntriesAll.push(...entries);
    }

    const following = new Set();
    const followingData = await readJson(zip, followingPath);
    const followingEntries = Array.isArray(followingData)
        ? followingData
        : (followingData.relationships_following || []);
    followingEntries.forEach(entry => addUsername(following, entry));

    const warning = detectPartialExport(followerEntriesAll, followingEntries);
    return { followers, following, warning };
}

// Instagram exports use "Last year" as the default date range. Then the
// followers file only has recent followers while following goes back further,
// which makes almost everyone look like they don't follow you back.
function detectPartialExport(followerEntries, followingEntries) {
    const oldest = entries => Math.min(...entries
        .map(entry => entry?.string_list_data?.[0]?.timestamp)
        .filter(Number.isFinite));
    const oldestFollower = oldest(followerEntries);
    const oldestFollowing = oldest(followingEntries);
    const ONE_YEAR = 366 * 24 * 60 * 60;
    const nowSeconds = Date.now() / 1000;

    if (Number.isFinite(oldestFollower) && Number.isFinite(oldestFollowing)
        && nowSeconds - oldestFollower <= ONE_YEAR
        && oldestFollower - oldestFollowing > 30 * 24 * 60 * 60) {
        const since = new Date(oldestFollower * 1000).toLocaleDateString('es');
        return `Atención: tu exportación solo incluye seguidores desde ${since}. `
            + 'Probablemente exportaste con el intervalo "Último año". Vuelve a exportar '
            + 'eligiendo "Desde el principio", si no los resultados de "No te siguen de vuelta" serán incorrectos.';
    }
    return null;
}

async function readJson(zip, path) {
    const content = await zip.file(path).async('string');
    try {
        return JSON.parse(content);
    } catch {
        throw new Error(`El archivo ${path} no es un JSON válido.`);
    }
}

// Instagram has changed the export format over time: the username can be
// in string_list_data[0].value or in title. Try both.
function addUsername(set, entry) {
    const username = entry?.string_list_data?.[0]?.value || entry?.title;
    if (username) {
        set.add(username.trim().toLowerCase());
    }
}

function displayResults(followers, following, warning) {
    const notFollowingBack = [...following].filter(user => !followers.has(user)).sort();
    const notFollowedBack = [...followers].filter(user => !following.has(user)).sort();

    resultsDiv.replaceChildren();
    if (warning) {
        const warningParagraph = document.createElement('p');
        warningParagraph.className = 'error';
        warningParagraph.textContent = warning;
        resultsDiv.appendChild(warningParagraph);
    }
    resultsDiv.append(
        buildList(`No te siguen de vuelta (${notFollowingBack.length})`, notFollowingBack),
        buildList(`Te siguen, pero tú no los sigues (${notFollowedBack.length})`, notFollowedBack)
    );
}

function buildList(title, users) {
    const section = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = title;
    section.appendChild(heading);

    if (users.length === 0) {
        const empty = document.createElement('p');
        empty.textContent = 'Nadie.';
        section.appendChild(empty);
        return section;
    }

    const list = document.createElement('ul');
    users.forEach(user => {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = `https://www.instagram.com/${encodeURIComponent(user)}/`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = user;
        item.appendChild(link);
        list.appendChild(item);
    });
    section.appendChild(list);
    return section;
}

function showMessage(text, isError = false) {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    if (isError) {
        paragraph.className = 'error';
    }
    resultsDiv.replaceChildren(paragraph);
}
