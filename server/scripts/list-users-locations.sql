SELECT u."Email", ls."Id", ls."Name", ls."Slug"
FROM "Users" u
LEFT JOIN "LocationSettings" ls ON ls."OwnerId" = u."Id"
ORDER BY u."Email", ls."Name";
