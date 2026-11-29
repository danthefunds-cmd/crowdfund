<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

/**
 * php artisan admin:create
 *
 * Asks for a name, email and password (hidden, typed twice) and creates an
 * admin. If the email already belongs to a user, that user becomes an admin
 * and gets the new password (and new name).
 */
#[Signature('admin:create')]
#[Description('Create an admin (or make an existing user an admin and set a new password)')]
class CreateAdmin extends Command
{
    private const MIN_PASSWORD = 10;
    private const TRIES = 3;

    public function handle(): int
    {
        if (! $this->input->isInteractive()) {
            $this->error('This command asks questions, so run it in a terminal without -n / --no-interaction.');

            return self::FAILURE;
        }

        $name = $this->askValid('Name', ['required', 'string', 'max:255']);
        $email = $this->askValid('Email', ['required', 'email', 'max:255']);
        if ($name === null || $email === null) {
            return self::FAILURE;
        }
        $email = strtolower($email);

        $user = User::where('email', $email)->first();
        if ($user) {
            $this->warn("A user with {$email} already exists. They will be made an admin and get this new password.");
        }

        $password = $this->askPassword();
        if ($password === null) {
            return self::FAILURE;
        }

        $user ??= new User(['email' => $email]);
        $existed = $user->exists;
        $user->name = $name;
        $user->password = $password; // hashed by the model's cast
        $user->is_admin = true;      // not mass-assignable, so set directly
        $user->save();

        // Log out any sessions this user already had.
        $user->tokens()->delete();

        $this->newLine();
        $this->info($existed
            ? "Done. {$email} is now an admin with the new password."
            : "Done. Admin {$email} created.");
        $this->line('Log in at the site\'s #/admin page.');

        return self::SUCCESS;
    }

    /** Ask a question until the answer passes the rules (max 3 tries). */
    private function askValid(string $question, array $rules): ?string
    {
        for ($i = 1; $i <= self::TRIES; $i++) {
            $answer = trim((string) $this->ask($question));
            $validator = Validator::make(['value' => $answer], ['value' => $rules], [], ['value' => strtolower($question)]);

            if ($validator->passes()) {
                return $answer;
            }
            $this->error($validator->errors()->first('value'));
        }

        $this->error('Too many invalid answers. Nothing was changed.');

        return null;
    }

    /** Ask for the password twice, hidden (max 3 tries). */
    private function askPassword(): ?string
    {
        for ($i = 1; $i <= self::TRIES; $i++) {
            $password = (string) $this->secret('Password (at least '.self::MIN_PASSWORD.' characters, hidden while you type)');

            if (mb_strlen($password) < self::MIN_PASSWORD) {
                $this->error('Password must be at least '.self::MIN_PASSWORD.' characters.');

                continue;
            }
            if ($password !== (string) $this->secret('Type the password again')) {
                $this->error('The passwords did not match. Please try again.');

                continue;
            }

            return $password;
        }

        $this->error('Too many attempts. Nothing was changed.');

        return null;
    }
}
