<?php

namespace Tests\Unit;

use App\Support\GambianPhone;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class GambianPhoneTest extends TestCase
{
    public static function accepted(): array
    {
        return [
            'Africell, 9 digits' => ['871234567', '+220 871 234 567', 'africell'],
            'QCell with +220 and spaces' => ['+220 83 123 4567', '+220 831 234 567', 'qcell'],
            'Comium with 00220' => ['00220-861-234-567', '+220 861 234 567', 'comium'],
            '220 without + in front' => ['220871234567', '+220 871 234 567', 'africell'],
            'Gamcel 7 digits' => ['9123456', '+220 912 3456', 'gamcel'],
            'Gamcel with +220' => ['+220 912 3456', '+220 912 3456', 'gamcel'],
        ];
    }

    #[DataProvider('accepted')]
    public function test_accepted_numbers_are_stored_in_one_format(string $input, string $stored, string $network): void
    {
        $this->assertNull(GambianPhone::problem($input));
        $this->assertSame($stored, GambianPhone::normalize($input));
        $this->assertSame($network, GambianPhone::network($input));
    }

    public static function refused(): array
    {
        return [
            'old 7-digit number' => ['7123456', GambianPhone::OLD_NUMBER_MESSAGE],
            'old 7-digit with +220' => ['+220 712 3456', GambianPhone::OLD_NUMBER_MESSAGE],
            'unknown 9-digit prefix' => ['771234567', GambianPhone::WRONG_PREFIX_MESSAGE],
            'too short' => ['87123', GambianPhone::INVALID_MESSAGE],
            'letters' => ['87ABC4567', GambianPhone::INVALID_MESSAGE],
            'empty' => ['', GambianPhone::INVALID_MESSAGE],
        ];
    }

    #[DataProvider('refused')]
    public function test_refused_numbers_explain_why(string $input, string $message): void
    {
        $this->assertSame($message, GambianPhone::problem($input));
        $this->assertNull(GambianPhone::normalize($input));
    }

    public function test_old_number_message_is_exactly_as_required(): void
    {
        $this->assertSame('Use the new 9-digit number, e.g. 87 XXX XXXX', GambianPhone::problem('7654321'));
    }

    public function test_networks_can_be_limited_per_payment_method(): void
    {
        // AfriMoney: Africell (87) only. QMoney: QCell (83) only.
        $this->assertNull(GambianPhone::problem('871234567', ['africell']));
        $this->assertSame('Use an Africell number starting with 87.', GambianPhone::problem('831234567', ['africell']));
        $this->assertSame('Use a QCell number starting with 83.', GambianPhone::problem('871234567', ['qcell']));
        $this->assertSame('Use a QCell number starting with 83.', GambianPhone::problem('9123456', ['qcell']));
    }
}
