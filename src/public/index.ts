import { RestClient } from "@linkurious/rest-client";

window.addEventListener("load", (_event) => {
    const restClient = new RestClient({ baseUrl: "../.." });

    void restClient.auth.getCurrentUser().then(data => {
        if(data.isSuccess())
            console.log(`Logged as ${data.body.username} (${data.body.email}), user #${data.body.id}`);
        else
            console.log(`Error ${data.body.key}: ${data.body.message}`);
    });
});

$(() => {
    $(".container").css("color",  "red");
});
