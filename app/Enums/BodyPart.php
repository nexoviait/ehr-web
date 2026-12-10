<?php

namespace App\Enums;

/**
 * Body parts a clinical record or test report can be linked to: 29 bone regions
 * and 17 organs. Keys are stable (they are stored in the database and used by the
 * web and mobile clients); "left"/"right" always mean the patient's own side.
 */
enum BodyPart: string
{
    // ---------------------------------------------------------------- Bones
    case Skull = 'skull';
    case Mandible = 'mandible';
    case CervicalSpine = 'cervical_spine';
    case ClavicleLeft = 'clavicle_left';
    case ClavicleRight = 'clavicle_right';
    case ScapulaLeft = 'scapula_left';
    case ScapulaRight = 'scapula_right';
    case Sternum = 'sternum';
    case Ribs = 'ribs';
    case ThoracicSpine = 'thoracic_spine';
    case LumbarSpine = 'lumbar_spine';
    case HumerusLeft = 'humerus_left';
    case HumerusRight = 'humerus_right';
    case ForearmLeft = 'forearm_left';
    case ForearmRight = 'forearm_right';
    case HandLeft = 'hand_left';
    case HandRight = 'hand_right';
    case Pelvis = 'pelvis';
    case SacrumCoccyx = 'sacrum_coccyx';
    case HipLeft = 'hip_left';
    case HipRight = 'hip_right';
    case FemurLeft = 'femur_left';
    case FemurRight = 'femur_right';
    case KneeLeft = 'knee_left';
    case KneeRight = 'knee_right';
    case LowerLegLeft = 'lower_leg_left';
    case LowerLegRight = 'lower_leg_right';
    case FootLeft = 'foot_left';
    case FootRight = 'foot_right';

    // ---------------------------------------------------------------- Organs
    case Brain = 'brain';
    case Eyes = 'eyes';
    case Thyroid = 'thyroid';
    case LungLeft = 'lung_left';
    case LungRight = 'lung_right';
    case Heart = 'heart';
    case Liver = 'liver';
    case Gallbladder = 'gallbladder';
    case Stomach = 'stomach';
    case Spleen = 'spleen';
    case Pancreas = 'pancreas';
    case KidneyLeft = 'kidney_left';
    case KidneyRight = 'kidney_right';
    case SmallIntestine = 'small_intestine';
    case LargeIntestine = 'large_intestine';
    case UrinaryBladder = 'urinary_bladder';
    case ReproductiveOrgans = 'reproductive_organs';

    /** English and Bangla names of each part, keyed without the side suffix. */
    private const NAMES = [
        'skull' => ['Skull', 'মাথার খুলি'],
        'mandible' => ['Jaw (mandible)', 'চোয়ালের হাড়'],
        'cervical_spine' => ['Neck spine (cervical)', 'ঘাড়ের মেরুদণ্ড'],
        'clavicle' => ['collarbone (clavicle)', 'কণ্ঠাস্থি (কলারবোন)'],
        'scapula' => ['shoulder blade (scapula)', 'কাঁধের হাড় (স্ক্যাপুলা)'],
        'sternum' => ['Breastbone (sternum)', 'বুকের হাড় (স্টার্নাম)'],
        'ribs' => ['Ribs', 'পাঁজর'],
        'thoracic_spine' => ['Upper back spine (thoracic)', 'বুকের মেরুদণ্ড'],
        'lumbar_spine' => ['Lower back spine (lumbar)', 'কোমরের মেরুদণ্ড'],
        'humerus' => ['upper arm (humerus)', 'বাহুর হাড় (হিউমেরাস)'],
        'forearm' => ['forearm (radius & ulna)', 'অগ্রবাহু (রেডিয়াস ও আলনা)'],
        'hand' => ['hand', 'হাত'],
        'pelvis' => ['Pelvis', 'শ্রোণিচক্র (পেলভিস)'],
        'sacrum_coccyx' => ['Sacrum & tailbone', 'স্যাক্রাম ও লেজের হাড়'],
        'hip' => ['hip joint', 'নিতম্বের জোড়া (হিপ)'],
        'femur' => ['thigh bone (femur)', 'ঊরুর হাড় (ফিমার)'],
        'knee' => ['knee', 'হাঁটু'],
        'lower_leg' => ['lower leg (tibia & fibula)', 'পায়ের নলা (টিবিয়া ও ফিবুলা)'],
        'foot' => ['foot', 'পায়ের পাতা'],
        'brain' => ['Brain', 'মস্তিষ্ক'],
        'eyes' => ['Eyes', 'চোখ'],
        'thyroid' => ['Thyroid gland', 'থাইরয়েড গ্রন্থি'],
        'lung' => ['lung', 'ফুসফুস'],
        'heart' => ['Heart', 'হৃৎপিণ্ড'],
        'liver' => ['Liver', 'যকৃৎ (লিভার)'],
        'gallbladder' => ['Gallbladder', 'পিত্তথলি'],
        'stomach' => ['Stomach', 'পাকস্থলী'],
        'spleen' => ['Spleen', 'প্লীহা'],
        'pancreas' => ['Pancreas', 'অগ্ন্যাশয়'],
        'kidney' => ['kidney', 'বৃক্ক (কিডনি)'],
        'small_intestine' => ['Small intestine', 'ক্ষুদ্রান্ত্র'],
        'large_intestine' => ['Large intestine', 'বৃহদন্ত্র'],
        'urinary_bladder' => ['Urinary bladder', 'মূত্রথলি'],
        'reproductive_organs' => ['Reproductive organs', 'প্রজনন অঙ্গ'],
    ];

    private const ORGANS = [
        'brain', 'eyes', 'thyroid', 'lung', 'heart', 'liver', 'gallbladder', 'stomach', 'spleen',
        'pancreas', 'kidney', 'small_intestine', 'large_intestine', 'urinary_bladder', 'reproductive_organs',
    ];

    public function side(): ?string
    {
        return match (true) {
            str_ends_with($this->value, '_left') => 'left',
            str_ends_with($this->value, '_right') => 'right',
            default => null,
        };
    }

    /** Key without the side suffix, e.g. "lung" for lung_left. */
    public function base(): string
    {
        return preg_replace('/_(left|right)$/', '', $this->value);
    }

    public function group(): string
    {
        return in_array($this->base(), self::ORGANS, true) ? 'organ' : 'bone';
    }

    public function labelEn(): string
    {
        $name = self::NAMES[$this->base()][0];

        return match ($this->side()) {
            'left' => 'Left '.$name,
            'right' => 'Right '.$name,
            default => $name,
        };
    }

    public function labelBn(): string
    {
        $name = self::NAMES[$this->base()][1];

        return match ($this->side()) {
            'left' => 'বাম '.$name,
            'right' => 'ডান '.$name,
            default => $name,
        };
    }

    /** @return array{key: string, en: string, bn: string, group: string, side: ?string} */
    public function toArray(): array
    {
        return [
            'key' => $this->value,
            'en' => $this->labelEn(),
            'bn' => $this->labelBn(),
            'group' => $this->group(),
            'side' => $this->side(),
        ];
    }
}
