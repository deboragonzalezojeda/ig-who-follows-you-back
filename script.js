const input = document.getElementById('exportedFile');
const processButton = document.getElementById('processButton');
const resultsDiv = document.getElementById('results');

processButton.addEventListener('click', async () => {
    var jzip = new JSZip();
    const file = input.files[0];
    if (!file) {
        alert('Por favor, selecciona un archivo zip.');
        return;
    }
    var filereader = new FileReader();
    filereader.onload = async (e) => {
        const data = e.target.result;
        jzip.loadAsync(data).then(async (zip) => {
            
            var followersFile = await zip.file("connections/followers_and_following/followers_1.json").async("string");
            const followersData = JSON.parse(followersFile);

            var followingFile = await zip.file("connections/followers_and_following/following.json").async("string");
            const followingData = JSON.parse(followingFile);

            processFollowersData(followersData, followingData);

        });
    };
    filereader.readAsArrayBuffer(file);
});

function processFollowersData(followersData, followingData) {
    const followers = followersData.map(follower => follower.string_list_data[0].value);
    const following = followingData.relationships_following.map(followed => followed.title);
    compareFollowingAndFollowers(followers, following);
}

function compareFollowingAndFollowers(followers, following) {
    const notFollowingBack = following.filter(user => !followers.includes(user));
    const notFollowedBack = followers.filter(user => !following.includes(user));
    displayResults(notFollowingBack, notFollowedBack);
}

function displayResults(notFollowingBack, notFollowedBack) {
    resultsDiv.innerHTML = `
        <h3>No te siguen de vuelta:</h3>
        <ul>${notFollowingBack.map(user => `<li>${user}</li>`).join('')}</ul>
        <h3>No sigues:</h3>
        <ul>${notFollowedBack.map(user => `<li>${user}</li>`).join('')}</ul>
    `;
}