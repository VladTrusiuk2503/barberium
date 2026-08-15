namespace server.Services;

public static class PasswordHasher
{
    public static string HashPassword(string password)
    {
        return BCrypt.Net.BCrypt.HashPassword(password);
    }

    public static bool VerifyPassword(string password, string storedHash)
    {
        if (string.IsNullOrEmpty(storedHash))
            return false;

        if (storedHash.StartsWith("$2", StringComparison.Ordinal))
            return BCrypt.Net.BCrypt.Verify(password, storedHash);

        // Legacy plaintext passwords (migrate on successful login)
        return storedHash == password;
    }

    public static bool NeedsRehash(string storedHash)
    {
        return !string.IsNullOrEmpty(storedHash) && !storedHash.StartsWith("$2", StringComparison.Ordinal);
    }
}
