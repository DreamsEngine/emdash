export function validateTitle(title: string): {
	length: number;
	status: "pass" | "warning" | "fail";
	message: string;
} {
	const length = title.length;

	if (length >= 50 && length <= 60) {
		return { length, status: "pass", message: "Title length is optimal" };
	}
	if ((length >= 30 && length < 50) || (length > 60 && length <= 70)) {
		return {
			length,
			status: "warning",
			message:
				length < 50
					? "Title is a bit short (aim for 50-60 characters)"
					: "Title is a bit long (aim for 50-60 characters)",
		};
	}
	return {
		length,
		status: "fail",
		message:
			length < 30
				? "Title is too short (minimum 30 characters)"
				: "Title is too long (maximum 70 characters)",
	};
}

export function validateDescription(description: string): {
	length: number;
	status: "pass" | "warning" | "fail";
	message: string;
} {
	const length = description.length;

	if (length >= 120 && length <= 160) {
		return { length, status: "pass", message: "Description length is optimal" };
	}
	if ((length >= 80 && length < 120) || (length > 160 && length <= 200)) {
		return {
			length,
			status: "warning",
			message:
				length < 120
					? "Description is a bit short (aim for 120-160 characters)"
					: "Description is a bit long (aim for 120-160 characters)",
		};
	}
	return {
		length,
		status: "fail",
		message:
			length < 80
				? "Description is too short (minimum 80 characters)"
				: "Description is too long (maximum 200 characters)",
	};
}
